#!/usr/bin/env python3
"""Build Hoist's site files from downloaded flag SVGs and country metadata.

usage: python3 -I tools/build.py <download-dir> <site-dir>

<download-dir> holds flags/<code>.svg (flagcdn.com), data/countries.json
(mledoze/countries) and data/want.txt (one flag code per line).
Writes <site-dir>/f/<code>.svg, rebuilt from a whitelist of SVG elements, attributes
and values (anything else stops the build), and
<site-dir>/places.json (one record per line). Run tools/analyse.cjs after it
to add the look-alike data.
"""
import json
import os
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

dl, site = sys.argv[1], sys.argv[2]
codes = [l.strip() for l in open(os.path.join(dl, 'data', 'want.txt')) if l.strip()]
world = {c['cca2'].lower(): c for c in json.load(open(os.path.join(dl, 'data', 'countries.json')))}


NAME = {'cg': 'Republic of the Congo', 'sh': 'Saint Helena', 'um': 'US Minor Outlying Islands',
        'hm': 'Heard and McDonald Islands', 'gs': 'South Georgia', 'tf': 'French Southern Lands'}
EXTRA = {
    'tr': ['Turkey'], 'cz': ['Czech Republic'], 'cd': ['Democratic Republic of the Congo', 'DRC', 'Congo-Kinshasa', 'Zaire'],
    'cg': ['Congo', 'Congo-Brazzaville', 'Republic of Congo'], 'us': ['USA', 'US', 'America', 'United States of America'],
    'gb': ['UK', 'Britain', 'Great Britain', 'GB'], 'nl': ['Holland'], 'kp': ['DPRK'], 'kr': ['Korea', 'ROK', 'Hanguk'],
    'va': ['Holy See', 'Vatican'], 'ci': ["Cote d'Ivoire"], 'cv': ['Cabo Verde'], 'tl': ['East Timor'],
    'mm': ['Burma'], 'sz': ['Swaziland'], 'mk': ['Macedonia', 'FYROM'], 'ae': ['UAE', 'Emirates'], 'ru': ['Russian Federation'],
    'sh': ['Saint Helena, Ascension and Tristan da Cunha', 'Ascension', 'Tristan da Cunha'],
    'um': ['United States Minor Outlying Islands'], 'hm': ['Heard Island and McDonald Islands'],
    'gs': ['South Georgia and the South Sandwich Islands'], 'tf': ['French Southern and Antarctic Lands'],
    'fk': ['Falklands', 'Malvinas'], 'bq': ['Bonaire', 'Sint Eustatius', 'Saba'], 'ps': ['State of Palestine', 'Palestinian Territories'],
    'gb-eng': ['England'], 'gb-sct': ['Scotland'], 'gb-wls': ['Wales', 'Cymru'],
    'nz': ['NZ'], 'pg': ['PNG'], 'cf': ['CAR'],
    'vi': ['US Virgin Islands', 'USVI'], 'vg': ['BVI'], 'hk': ['HK'], 'sa': ['KSA'], 'cn': ['PRC'], 'tw': ['ROC', 'Formosa'],
    'ba': ['BiH'], 'fm': ['FSM'], 'ge': ['Republic of Georgia'], 'pf': ['Tahiti'], 'ws': ['Western Samoa'], 'by': ['Belorussia'],
    'ir': ['Persia'], 'th': ['Siam'], 'lk': ['Ceylon'], 'kh': ['Kampuchea'], 'bf': ['Upper Volta'], 'et': ['Abyssinia'],
    'eg': ['Misr'], 'hu': ['Magyarország'], 'gl': ['Kalaallit Nunaat'], 'ch': ['Helvetia'],
}
# Corrections to the country data.
CAPITAL = {'gq': ['Ciudad de la Paz'], 'mn': ['Ulaanbaatar'], 'sz': ['Mbabane', 'Lobamba'],
           'lk': ['Colombo', 'Sri Jayawardenepura Kotte'], 'bo': ['Sucre', 'La Paz']}
SUBREGION = {'ss': 'Eastern Africa'}
PARENT = {}
for codes_, parent, label in [
    ('as gu mp pr vi um', 'us', 'Territory of the United States'),
    ('ai bm fk gi gs io ky ms pn sh tc vg', 'gb', 'British overseas territory'),
    ('gg je im', 'gb', 'British Crown dependency'),
    ('gf gp mq re yt', 'fr', 'Overseas region of France'),
    ('bl mf pm pf wf nc tf', 'fr', 'Overseas territory of France'),
    ('aw cw sx', 'nl', 'Country within the Kingdom of the Netherlands'),
    ('bq', 'nl', 'Special municipalities of the Netherlands'),
    ('gl fo', 'dk', 'Self-governing territory of Denmark'),
    ('ax', 'fi', 'Autonomous region of Finland'),
    ('bv sj', 'no', 'Territory of Norway'),
    ('cc cx hm nf', 'au', 'External territory of Australia'),
    ('ck nu', 'nz', 'Self-governing, in free association with New Zealand'),
    ('tk', 'nz', 'Territory of New Zealand'),
    ('hk mo', 'cn', 'Special administrative region of China'),
    ('eh', None, 'Disputed territory'),
    ('aq', None, 'Governed under the Antarctic Treaty'),
]:
    for c in codes_.split():
        PARENT[c] = (parent, label)
OBSERVER = {'ps': 'UN observer state', 'va': 'UN observer state', 'xk': 'Partially recognized state',
            'tw': 'Partially recognized state'}
MANUAL = {
    'eu': dict(n='European Union', o='European Union', a=['EU'], r='Europe', s='', cap=['Brussels'], ll=None,
               k='o', st='Union of 27 European countries'),
    'un': dict(n='United Nations', o='United Nations', a=['UN'], r='World', s='', cap=['New York'], ll=None,
               k='o', st='International organization'),
    'gb-eng': dict(n='England', o='England', a=[], r='Europe', s='Northern Europe', cap=['London'],
                   ll=[52.5, -1.5], k='n', p='gb', st='Country of the United Kingdom'),
    'gb-sct': dict(n='Scotland', o='Scotland', a=[], r='Europe', s='Northern Europe', cap=['Edinburgh'],
                   ll=[56.8, -4.2], k='n', p='gb', st='Country of the United Kingdom'),
    'gb-wls': dict(n='Wales', o='Wales', a=[], r='Europe', s='Northern Europe', cap=['Cardiff'],
                   ll=[52.3, -3.7], k='n', p='gb', st='Country of the United Kingdom'),
}
NOTE = {
    'af': 'Shown as the UN still lists it. Since 2021 the Taliban government has flown a white flag bearing the shahada in black.',
    'sy': 'Adopted in 2025: green, white and black with three red stars, replacing the red, white and black flag used since 1980.',
    'mr': 'The red stripes at top and bottom were added in 2017.',
    'mm': 'Adopted in 2010.',
    'gq': 'The capital moved from Malabo to Ciudad de la Paz by decree in January 2026.',
    'kg': 'Redrawn in December 2023, when the sun’s wavy rays were made straight.',
    'hn': 'Flown in turquoise since 2022, the shade set by a 1949 law. Darker blue had been used for decades.',
    'ly': 'Restored in 2011: the flag Libya flew at independence in 1951.',
    'mq': 'Martinique adopted its red, green and black flag in 2023.',
    're': 'Shown with the popular Lo Mahavéli flag; the official flag is the French tricolor.',
    'mf': 'Saint Martin flies the French tricolor.',
    'gp': 'Shown with a widely used local flag; the official flag is the French tricolor.',
    'yt': 'Shown with the flag of the departmental council; the official flag is the French tricolor.',
    'pm': 'Shown with the local flag, flown widely but unofficial; the official flag is the French tricolor.',
    'bl': 'Shown with its coat of arms on white, used locally; the official flag is the French tricolor.',
    'wf': 'Shown with the local flag, flown widely but unofficial; the official flag is the French tricolor.',
    'nc': 'New Caledonia flies this Kanak flag alongside the French tricolor, as approved in 2010.',
    'bv': 'Bouvet Island flies the flag of Norway.',
    'sj': 'Svalbard and Jan Mayen fly the flag of Norway.',
    'um': 'The US Minor Outlying Islands fly the flag of the United States.',
    'hm': 'Heard Island and McDonald Islands fly the flag of Australia.',
    'td': 'Almost the same flag as Romania’s, with a slightly darker blue.',
    'ro': 'Almost the same flag as Chad’s, with a slightly lighter blue.',
    'id': 'The same design as Monaco’s flag, but longer: 2:3, where Monaco’s is 4:5.',
    'mc': 'The same design as Indonesia’s flag, but closer to square: 4:5, where Indonesia’s is 2:3.',
    'np': 'The only national flag that is not a rectangle.',
    'qa': 'At 11:28, the longest proportions of any national flag.',
    'ch': 'One of only two square national flags, with Vatican City.',
    'va': 'One of only two square national flags, with Switzerland.',
    'eu': 'Designed for the Council of Europe in 1955 and taken up by the European Communities in 1985.',
    'un': 'Adopted in 1947: a map of the world ringed by olive branches.',
}


def attr(tag, name):
    m = re.search(r'\s%s="([^"]*)"' % re.escape(name), tag)
    return m.group(1) if m else None


def num(v):
    m = re.match(r'^\s*([0-9.]+)\s*(px)?\s*$', v or '')
    return float(m.group(1)) if m else None


def fmt(x):
    return ('%.3f' % x).rstrip('0').rstrip('.')


SVG, XLINK, XMLNS = 'http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/XML/1998/namespace'
ELEMENTS = {'svg', 'g', 'path', 'use', 'defs', 'clipPath', 'circle', 'ellipse', 'rect', 'linearGradient',
            'radialGradient', 'stop', 'style'}
NUM = re.compile(r'^[-+0-9.eE%a-z\s,]*$')
PATH = re.compile(r'^[MmLlHhVvCcSsQqTtAaZz0-9.eE,\s+-]*$')
TRANSFORM = re.compile(r'^(\s*(matrix|translate|scale|rotate|skewX|skewY)\([-+0-9.eE,\s]*\)\s*)*$')
PAINT = re.compile(r'^(none|currentColor|#[0-9a-fA-F]{3,8}|[a-zA-Z]+|url\(#[\w-]+\)|rgba?\([0-9.,\s%]+\))$')
REF = re.compile(r'^url\(#[\w-]+\)$')
HREF = re.compile(r'^#[\w-]+$')
IDENT = re.compile(r'^[\w -]+$')
WORDS = re.compile(r'^[\w\s.,-]+$')
DECL = r'[-a-z]+\s*:\s*(?:[#\w.,%\s-]|\((?:#[\w-]+|[-+0-9.,\s%]+)\))*'
STYLE_ATTR = re.compile(r'^\s*(%s)?(\s*;\s*(%s)?)*\s*$' % (DECL, DECL))
STYLE_SHEET = re.compile(r'^(\s*\.[\w-]+(\s*,\s*\.[\w-]+)*\s*\{\s*(%s)?(\s*;\s*(%s)?)*\s*\}\s*)+$' % (DECL, DECL))
RULES = {}
for names, rx in [
    ('cx cy r rx ry x y x1 x2 y1 y2 width height offset opacity fill-opacity stop-opacity stroke-opacity '
     'stroke-width stroke-miterlimit fx fy font-size letter-spacing word-spacing viewBox version', NUM),
    ('d', PATH), ('transform gradientTransform', TRANSFORM), ('fill stroke stop-color color', PAINT),
    ('clip-path', REF), ('href xlink:href', HREF), ('id class', IDENT),
    ('clip-rule fill-rule stroke-linecap stroke-linejoin clipPathUnits gradientUnits color-rendering '
     'image-rendering shape-rendering text-rendering overflow paint-order preserveAspectRatio xml:space '
     'font-family font-weight', WORDS),
    ('style', STYLE_ATTR),
]:
    for n in names.split():
        RULES[n] = rx
DROP = {'aria-label'}  # two coats of arms carry their motto as a label; not needed


def tidy_style(v):
    """Drop editor and font declarations from a style attribute: the flags hold no text."""
    keep = [d for d in v.split(';') if d.strip() and not re.match(r'\s*(-|font|line-height)', d)]
    return ';'.join(d.strip() for d in keep)


def esc(v):
    return v.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def rebuild(svg, code):
    """Parse a flag SVG and write it back using only whitelisted elements, attributes and values."""
    if re.search(r'<!DOCTYPE|<!ENTITY|<\?xml-stylesheet', svg):
        sys.exit(f'{code}: DOCTYPE, entity or stylesheet instruction; refusing to build')
    root = ET.fromstring(svg)
    uses_xlink = False

    def name_of(k):
        if k.startswith('{%s}' % XLINK):
            return 'xlink:' + k.split('}')[1]
        if k.startswith('{%s}' % XMLNS):
            return 'xml:' + k.split('}')[1]
        if k.startswith('{'):
            sys.exit(f'{code}: attribute in an unknown namespace: {k}')
        return k

    def emit(el, extra=None):
        nonlocal uses_xlink
        if not el.tag.startswith('{%s}' % SVG):
            sys.exit(f'{code}: element outside the SVG namespace: {el.tag}')
        tag = el.tag.split('}')[1]
        if tag not in ELEMENTS:
            sys.exit(f'{code}: element <{tag}> is not on the whitelist')
        attrs = []
        for k, v in el.attrib.items():
            n = name_of(k)
            if n in DROP or (extra is not None and n in extra):
                continue
            if n == 'style':
                v = tidy_style(v)
                if not v:
                    continue
            if n not in RULES:
                sys.exit(f'{code}: attribute {n} on <{tag}> is not on the whitelist')
            if not RULES[n].match(v):
                sys.exit(f'{code}: value {v[:80]!r} of {n} on <{tag}> failed its check')
            uses_xlink |= n.startswith('xlink:')
            attrs.append(f' {n}="{esc(v)}"')
        if extra:
            attrs += [f' {k}="{esc(v)}"' for k, v in extra.items()]
        text = (el.text or '').strip()
        if text and tag != 'style':
            sys.exit(f'{code}: text inside <{tag}>')
        if tag == 'style' and text and not STYLE_SHEET.match(text):
            sys.exit(f'{code}: style sheet failed its check: {text[:120]!r}')
        if any((c.tail or '').strip() for c in el):
            sys.exit(f'{code}: stray text between elements')
        inner = esc(text) if tag == 'style' else ''.join(emit(c) for c in el)
        return f'<{tag}{"".join(attrs)}>{inner}</{tag}>' if inner else f'<{tag}{"".join(attrs)}/>'

    return root, emit, lambda: uses_xlink


def normalise(svg, code):
    root, emit, xlink = rebuild(svg, code)
    w, h, vb = num(root.get('width')), num(root.get('height')), root.get('viewBox')
    box = [float(x) for x in re.split(r'[\s,]+', vb.strip())] if vb else None
    if w is None or h is None:
        w, h = box[2], box[3]
    stretched = root.get('preserveAspectRatio') == 'none'
    if box and not stretched and abs(box[2] / box[3] - w / h) > 0.01 * (w / h):
        print(f'  note {code}: width/height {w}x{h} differ from viewBox {vb}; using viewBox')
        w, h = box[2], box[3]
    if not vb:
        vb = f'0 0 {fmt(w)} {fmt(h)}'
    extra = {'width': fmt(w), 'height': fmt(h), 'viewBox': vb, 'preserveAspectRatio': 'none'}
    body = emit(root, extra)
    head = '<svg xmlns="%s"%s' % (SVG, ' xmlns:xlink="%s"' % XLINK if xlink() else '')
    return head + body[len('<svg'):], w, h


PROPORTION = {'np': 'pennant', 'qa': '11:28'}  # flagcdn's Qatar is 9:23 to within 0.5%


def proportion(w, h, code):
    if code in PROPORTION:
        return PROPORTION[code]
    r = h / w
    for q in range(1, 41):
        p = round(r * q)
        if p and abs(p / q - r) / r < 0.005:
            return f'{p}:{q}'
    return None


def plain(s):
    t = unicodedata.normalize('NFD', s)
    t = ''.join(ch for ch in t if unicodedata.category(ch) != 'Mn')
    return t if re.fullmatch(r"[A-Za-z0-9 .,'()&-]+", t) else None


def record(code):
    if code in MANUAL:
        r = dict(MANUAL[code])
    else:
        c = world[code]
        r = dict(n=NAME.get(code, c['name']['common']), o=c['name']['official'], r=c['region'],
                 s=SUBREGION.get(code, c.get('subregion', '')), cap=CAPITAL.get(code, c.get('capital', [])),
                 ll=c.get('latlng') or None)
        al = [c['name']['common'], c['name']['official']] + c.get('altSpellings', [])
        r['a'] = [a for a in al if plain(a) and not re.fullmatch(r'[A-Z]{2}', a)]
        if code in PARENT:
            r['k'], (r['p'], r['st']) = 't', PARENT[code]
        elif c.get('unMember') or code in OBSERVER:
            r['k'], r['st'] = 'c', OBSERVER.get(code, 'UN member state')
        else:
            sys.exit(f'{code}: no kind assigned')
    seen, keep = {r['n'].lower()}, []
    for a in r.get('a', []) + EXTRA.get(code, []):
        if a.lower() not in seen:
            seen.add(a.lower())
            keep.append(a)
    r['a'] = keep
    if code in NOTE:
        r['note'] = NOTE[code]
    return {'c': code, **r}


os.makedirs(os.path.join(site, 'f'), exist_ok=True)
out = []
for code in codes:
    svg = open(os.path.join(dl, 'flags', code + '.svg'), encoding='utf-8').read()
    svg, w, h = normalise(svg, code)
    with open(os.path.join(site, 'f', code + '.svg'), 'w', encoding='utf-8') as fh:
        fh.write(svg)
    rec = record(code)
    rec.update(w=round(w, 3), h=round(h, 3), pr=proportion(w, h, code))
    if rec['pr'] is None:
        print(f'  note {code}: no simple proportion for {w}x{h}')
    out.append(rec)

out.sort(key=lambda r: unicodedata.normalize('NFD', r['n']).lower())
with open(os.path.join(site, 'places.json'), 'w', encoding='utf-8') as fh:
    fh.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in out) + '\n]\n')
kinds = {}
for r in out:
    kinds[r['k']] = kinds.get(r['k'], 0) + 1
print(f'{len(out)} places written: {kinds}')
