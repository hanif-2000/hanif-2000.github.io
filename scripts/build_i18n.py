#!/usr/bin/env python3
"""Build the translated copies of the site (/es/, /de/, /fr/, ...: see LANGS) from the English pages.

English is the source. Edit index.html (and re-run build_pages.py) as usual, then:

    python3 scripts/build_i18n.py            # writes one folder per language, language switcher, hreflang, sitemap
    python3 scripts/build_i18n.py --check    # also exits 1 if any text has no translation

Translations live in i18n/<lang>.json as {"English text": "translation"}. A text that is
missing falls back to English and is listed in i18n/missing.txt, so a new sentence on
the English page never breaks the build; translate it and re-run.

What is not translated on purpose: client reviews (the clients' own words), posts
(posts.json is English), code samples, and anything inside <svg>/<pre>/<script> except
the JS strings listed under "js:" keys.
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://hanif-2000.github.io'
LANGS = {'es': 'Español', 'de': 'Deutsch', 'fr': 'Français', 'pt': 'Português (Brasil)', 'it': 'Italiano', 'ar': 'العربية', 'ja': '日本語', 'zh': '简体中文'}
LOCALE = {'pt': 'pt-BR'}   # URL folder -> lang / hreflang value


def loc(l):
    return LOCALE.get(l, l)


RTL = {'ar'}
# Inter has no Arabic, Japanese or Chinese glyphs: load a matching Google font for those pages only
FONTS = {'ar': 'Noto+Sans+Arabic:wght@400;500;600;700;800', 'ja': 'Noto+Sans+JP:wght@400;500;700;800',
         'zh': 'Noto+Sans+SC:wght@400;500;700;800'}
PAGES = ['', 'work/', 'open-source/', 'reviews/', 'privacy/']   # URL paths, '' = home

INLINE = {'a', 'b', 'i', 'em', 'strong', 'code', 'span', 'br', 'small', 'sub', 'sup', 'time', 'abbr', 'kbd', 'wbr'}
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'wbr', 'source', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'use', 'stop', 'ellipse'}
SKIP = {'svg', 'pre', 'blockquote', 'textarea'}
SKIP_CLASS = re.compile(r'\bclass="[^"]*\b(review|oss-term|who|stars|lang-pick)\b')
OSS_JS = ['downloads', '{n} npm downloads', '+{n} in the last 7 days', '{n} npm packages · {d} downloads']   # assets/oss.js
ATTRS = ('alt', 'title', 'aria-label', 'placeholder', 'data-more', 'data-name', 'data-clients')
META = re.compile(r'<meta (?:name="description"|property="og:(?:title|description)") content="([^"]*)"')
TOKEN = re.compile(r'<!--.*?-->|<script\b.*?</script>|<style\b.*?</style>|<[^>]+>|[^<]+', re.S)
JS_STR = re.compile(r"'((?:[^'\\\n]|\\.)*)'")
LETTERS = re.compile(r'[A-Za-z]{2}')
TAGS = re.compile(r'<[^>]+>')
JS_WORDS = {'Copy', 'Sending…'}   # one-word UI strings in the inline scripts
JS_CODE = re.compile(r'^\.|^\d+px|:$|^send failed$|^[\s<]*<(?!p class="posts-empty")|[();=]|^\(|prefers-|perspective|^\s|\s$')


def norm(t):
    return re.sub(r'\s+', ' ', t).strip()


def tag_name(tok):
    m = re.match(r'</?([a-zA-Z0-9-]+)', tok)
    return m.group(1).lower() if m else ''


def balanced(toks):
    stack = []
    for t in toks:
        if not t.startswith('<') or t.startswith('<!--'):
            continue
        n = tag_name(t)
        if n in VOID or t.endswith('/>'):
            continue
        if t.startswith('</'):
            if not stack or stack.pop() != n:
                return False
        else:
            stack.append(n)
    return not stack


class Page:
    """Splits a page into translatable units and rebuilds it with a lookup function."""

    def __init__(self, src):
        self.toks = TOKEN.findall(src)
        assert ''.join(self.toks) == src, 'tokenizer lost text'

    def units(self):
        """Yield (kind, key) for every translatable piece, in page order."""
        out = []
        self._walk(lambda kind, key: out.append((kind, key)) or None)
        return out

    def render(self, tr):
        return ''.join(self._walk(tr))

    def _walk(self, tr):
        res, seg, stack, skip_depth, skip_root = [], [], [], [0], ['']

        def T(kind, key):
            v = tr(kind, key)
            return key if v is None else v

        def run(raw):
            """Translate one balanced inline run. A run made only of sibling elements
            (nav links, tag chips, label + count) is split into its children."""
            if not LETTERS.search(html.unescape(re.sub(r'<[^>]+>', '', raw))):
                return raw
            parts = TOKEN.findall(raw)
            kids, depth, start, top_text = [], 0, None, False
            for i, p in enumerate(parts):
                if p.startswith('<'):
                    n = tag_name(p)
                    void = n in VOID or p.endswith('/>')
                    if depth == 0:
                        start = i
                    if not void:
                        depth += -1 if p.startswith('</') else 1
                    if depth == 0:
                        kids.append((start, i))
                elif depth == 0 and p.strip():
                    top_text = True
            if not top_text and kids:
                out, last = [], 0
                for a_, b_ in kids:
                    out.append(''.join(parts[last:a_]))
                    if a_ == b_:
                        out.append(self._attrs(parts[a_], T))
                    else:
                        out.append(self._attrs(parts[a_], T) + run(''.join(parts[a_ + 1:b_])) + parts[b_])
                    last = b_ + 1
                out.append(''.join(parts[last:]))
                return ''.join(out)
            lead = raw[:len(raw) - len(raw.lstrip())]
            trail = raw[len(raw.rstrip()):]
            return lead + T('html', norm(raw)) + trail

        def flush():
            if not seg:
                return
            raw = ''.join(seg)
            seg.clear()
            parts = TOKEN.findall(raw)
            if balanced(parts):
                res.append(run(raw))
            else:   # unbalanced inline run: translate each text node on its own
                for p in parts:
                    if p.startswith('<'):
                        res.append(self._attrs(p, T))
                    elif LETTERS.search(p):
                        lead = p[:len(p) - len(p.lstrip())]
                        trail = p[len(p.rstrip()):]
                        res.append(lead + T('html', norm(p)) + trail)
                    else:
                        res.append(p)

        for tok in self.toks:
            if tok.startswith('<script'):
                flush()
                res.append(self._script(tok, T))
                continue
            if tok.startswith('<!--') or tok.startswith('<style'):
                flush()
                res.append(tok)
                continue
            if tok.startswith('<'):
                n = tag_name(tok)
                closing = tok.startswith('</')
                void = n in VOID or tok.endswith('/>') or tok.startswith('<!')
                if skip_depth[0]:
                    res.append(self._attrs(tok, T) if skip_root[0] == 'svg' else tok)   # map pin tooltips
                    if not void:
                        if closing:
                            stack.pop()
                            if len(stack) < skip_depth[0]:
                                skip_depth[0] = 0
                        else:
                            stack.append(n)
                    continue
                if not closing and not void and (n in SKIP or SKIP_CLASS.search(tok)):
                    flush()
                    res.append(self._attrs(tok, T))
                    stack.append(n)
                    skip_depth[0] = len(stack)
                    skip_root[0] = n
                    continue
                if n in INLINE:
                    seg.append(tok)   # attributes are translated when the run is rendered
                    if not void:
                        stack.pop() if closing else stack.append(n)
                    continue
                flush()
                res.append(self._attrs(tok, T))
                if not void:
                    if closing:
                        stack.pop()
                    else:
                        stack.append(n)
                continue
            if skip_depth[0]:
                res.append(tok)
            else:
                seg.append(tok)
        flush()
        return res

    @staticmethod
    def _attrs(tok, T):
        def one(m):
            v = html.unescape(m.group(2))
            if not LETTERS.search(v):
                return m.group(0)
            return f'{m.group(1)}="{html.escape(T("attr", norm(v)), quote=True)}"'
        tok = re.sub(r'\b(' + '|'.join(ATTRS) + r')="([^"]*)"', one, tok)
        mm = META.match(tok)
        if mm:
            v = html.unescape(mm.group(1))
            tok = tok.replace(f'content="{mm.group(1)}"', f'content="{html.escape(T("attr", norm(v)), quote=True)}"')
        return tok

    @staticmethod
    def _script(tok, T):
        if 'application/ld+json' in tok or ' src=' in tok.split('>', 1)[0]:
            return tok

        def one(m):
            s = m.group(1)
            if s not in JS_WORDS and (' ' not in s or not LETTERS.search(s) or JS_CODE.search(s)):
                return m.group(0)   # identifiers, selectors, CSS, markup fragments
            v = T('js', s)
            return "'" + v.replace('\\', '\\\\').replace("'", "\\'") + "'" if v != s else m.group(0)
        return JS_STR.sub(one, tok)


NUM = re.compile(r'\d+(?:\.\d+)?')


def renumber(key, d):
    """A counted string ("View all 7 packages") whose number changed since it was
    translated: reuse the translation of the same sentence with the old number."""
    shape = NUM.sub('#', key)
    if shape == key:
        return None
    for k, v in d.items():
        if NUM.sub('#', k) == shape and NUM.findall(v) == NUM.findall(k):
            new = iter(NUM.findall(key))
            return NUM.sub(lambda m: next(new), v)
    return None


def lang_href(lang, path):
    return f'/{path}' if lang == 'en' else f'/{lang}/{path}'


def switcher(cur, path):
    names = {'en': 'English', **LANGS}
    links = ''.join(
        f'<a href="{lang_href(l, path)}" hreflang="{loc(l)}" lang="{loc(l)}"{" aria-current=\"true\"" if l == cur else ""}>{n}</a>'
        for l, n in names.items())
    return (f'<details class="lang-pick"><summary aria-label="Language: {names[cur]}">'
            f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">'
            f'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>'
            f'{cur.upper()}</summary><div class="lang-menu">{links}</div></details>')


def alternates(path):
    out = [f'<link rel="alternate" hreflang="en" href="{SITE}/{path}">']
    out += [f'<link rel="alternate" hreflang="{loc(l)}" href="{SITE}/{l}/{path}">' for l in LANGS]
    out.append(f'<link rel="alternate" hreflang="x-default" href="{SITE}/{path}">')
    return '\n'.join(out)


def fill_markers(src, lang, path):
    src = re.sub(r'<!--lang-switch-->.*?<!--/lang-switch-->',
                 lambda m: '<!--lang-switch-->' + switcher(lang, path) + '<!--/lang-switch-->', src, flags=re.S)
    src = re.sub(r'<!--hreflang-->.*?<!--/hreflang-->',
                 lambda m: '<!--hreflang-->\n' + alternates(path) + '\n<!--/hreflang-->', src, flags=re.S)
    assert '<!--lang-switch-->' in src and '<!--hreflang-->' in src, f'markers missing on /{path}'
    return src


def stamp_sw():
    """Write a version into sw.js from the site's pages and assets, so a deploy that changes any
    of them makes browsers drop the old offline cache. posts.json and post images are left out:
    they change without a rebuild and are fetched network-first / under new file names."""
    import hashlib
    h = hashlib.sha256()
    files = [p for p in ROOT.rglob('*') if p.is_file()
             and p.suffix in {'.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.webmanifest'}
             and not {'.git', 'scripts', 'i18n', 'node_modules'} & set(p.relative_to(ROOT).parts)
             and p.relative_to(ROOT).parts[:2] != ('assets', 'posts')
             and p.name != 'sw.js']
    for p in sorted(files):
        h.update(str(p.relative_to(ROOT)).encode())
        h.update(p.read_bytes())
    sw = ROOT / 'sw.js'
    src, n = re.subn(r"const VERSION = '[^']*';", f"const VERSION = '{h.hexdigest()[:12]}';", sw.read_text(), count=1)
    assert n == 1, 'VERSION line not found in sw.js'
    sw.write_text(src)
    print('sw.js version', h.hexdigest()[:12])


def localize_links(src, lang, path):
    def href(m):
        attr, url = m.group(1), m.group(2)
        if url.startswith('/assets/') or url.startswith('/posts.json') or url.startswith('//'):
            return m.group(0)
        if url == '/' or re.match(r'/(work|open-source|reviews|privacy)/|/#', url):
            return f'{attr}="/{lang}{url}"'
        return m.group(0)

    # links inside the language switcher and hreflang alternates must keep their targets
    keep = {}

    def stash(m):
        keep[len(keep)] = m.group(0)
        return f'\0{len(keep) - 1}\0'
    src = re.sub(r'<!--lang-switch-->.*?<!--/lang-switch-->|<!--hreflang-->.*?<!--/hreflang-->', stash, src, flags=re.S)
    src = re.sub(r'\b(href)="(/[^"]*)"', href, src)
    src = re.sub(r'\0(\d+)\0', lambda m: keep[int(m.group(1))], src)
    src = src.replace('<html lang="en">', f'<html lang="{loc(lang)}"' + (' dir="rtl"' if lang in RTL else '') + '>', 1)
    if lang in FONTS:
        src = src.replace('&display=swap" rel="stylesheet">', f'&family={FONTS[lang]}&display=swap" rel="stylesheet">', 1)
    src = src.replace(f'<link rel="canonical" href="{SITE}/{path}">', f'<link rel="canonical" href="{SITE}/{lang}/{path}">')
    src = src.replace(f'<meta property="og:url" content="{SITE}/{path}">', f'<meta property="og:url" content="{SITE}/{lang}/{path}">')
    return src


def write_sitemap():
    old = (ROOT / 'sitemap.xml').read_text()
    lastmod = dict(re.findall(r'<loc>([^<]+)</loc>\s*<lastmod>([^<]+)</lastmod>', old))
    rows = []
    for path in PAGES:
        alts = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{loc(l)}" href="{SITE}{lang_href(l, path)}"/>'
                       for l in ['en', *LANGS])
        alts += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{SITE}/{path}"/>'
        for l in ['en', *LANGS]:
            url = f'{SITE}{lang_href(l, path)}'
            lm = lastmod.get(url) or lastmod.get(f'{SITE}/{path}', '')
            rows.append(f'  <url>\n    <loc>{url}</loc>' + (f'\n    <lastmod>{lm}</lastmod>' if lm else '') +
                        f'\n    <changefreq>monthly</changefreq>\n    <priority>{"1.0" if not path and l == "en" else "0.8"}</priority>{alts}\n  </url>')
    (ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                                       '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
                                       + '\n'.join(rows) + '\n</urlset>\n')


def main():
    check = '--check' in sys.argv
    i18n = ROOT / 'i18n'
    i18n.mkdir(exist_ok=True)
    keys, seen = [], set()
    sources = {}
    for path in PAGES:
        f = ROOT / path / 'index.html'
        src = fill_markers(f.read_text(), 'en', path)
        f.write_text(src)                       # English page gets the switcher + hreflang too
        sources[path] = src
        for kind, key in Page(src).units():
            k = f'js:{key}' if kind == 'js' else key
            if k not in seen:
                seen.add(k)
                keys.append(k)
    keys += [f'js:{k}' for k in OSS_JS]
    keep = set(json.loads((i18n / 'keep.json').read_text())) if (i18n / 'keep.json').exists() else set()
    (i18n / 'strings.json').write_text(json.dumps(keys, ensure_ascii=False, indent=1) + '\n')

    missing_all = []
    for lang in LANGS:
        dict_file = i18n / f'{lang}.json'
        d = json.loads(dict_file.read_text()) if dict_file.exists() else {}
        missing, bad = [], []

        def tr(kind, key):
            k = f'js:{key}' if kind == 'js' else key
            if k in keep:
                return key
            v = d.get(k)
            if v is None:
                v = renumber(k, d)
            if v is None:
                missing.append(k)
            elif kind == 'html' and sorted(TAGS.findall(v)) != sorted(TAGS.findall(key)):
                bad.append(k)
                return None
            return v

        for path in PAGES:
            out = Page(sources[path]).render(tr)
            out = fill_markers(out, lang, path)
            oss = {k: d['js:' + k] for k in OSS_JS if d.get('js:' + k)}
            out = out.replace('<script src="/assets/oss.js"', '<script>window.I18N=' + json.dumps(oss, ensure_ascii=False) + '</script>\n<script src="/assets/oss.js"', 1)
            out = localize_links(out, lang, path)
            dest = ROOT / lang / path / 'index.html'
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(out)
        missing += [f'js:{k}' for k in OSS_JS if f'js:{k}' not in d]
        unused = [k for k in d if k not in keys]
        uniq = list(dict.fromkeys(missing))
        print(f'{lang}: {len(keys) - len(uniq)}/{len(keys)} done, {len(uniq)} missing, {len(unused)} unused, {len(set(bad))} with changed markup')
        missing_all += [f'{lang}\tMARKUP\t{k}' for k in dict.fromkeys(bad)]
        missing_all += [f'{lang}\t{k}' for k in uniq]
    (i18n / 'missing.txt').write_text('\n'.join(missing_all) + ('\n' if missing_all else ''))
    write_sitemap()
    stamp_sw()
    if check and missing_all:
        sys.exit(1)


if __name__ == '__main__':
    main()
