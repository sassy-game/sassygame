# Builds the design options site (../site) from the canvas frames in ./canvas.
#
#   python design-options/src/build.py
#
# Each option gets a folder of plain HTML pages, one per screen. The frames come from the
# design canvas (*.dc.html); this script strips the canvas wrapper, fills the template holes
# with a default state and marks the live parts so proto.js can drive them.
# Option names are neutral on purpose: the reviewer never sees which tool made a design.
import json, os, re, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CANVAS = os.path.join(HERE, 'canvas')
SITE = os.path.normpath(os.path.join(HERE, '..', 'site'))
# --app builds the same pages into the main app instead (app/public/design, served at /design behind the staging gate).
# The app has its own comment route, robots and link previews, so those parts of the stand-alone site are left out.
APP = '--app' in sys.argv
if APP:
    SITE = os.path.normpath(os.path.join(HERE, '..', '..', 'app', 'public', 'design'))
APP_SKIP = {'vercel.json', '.vercelignore', 'robots.txt'}
APP_FEEDBACK_API = '/api/design-feedback'

FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link href="https://fonts.googleapis.com/css2?family=Onest:wght@300;400;500;600&amp;family=Yeseva+One&amp;display=swap" rel="stylesheet">')

CARDS = [(1, 'What made you smile for the first time today?'), (1, 'What does your perfect Sunday morning look like?'),
         (1, 'What is one small thing that always makes you happy?'), (2, 'What was the first thing you noticed about me?'),
         (2, 'When did you last feel completely free?'), (2, 'What is a compliment you will never forget?'),
         (3, "What would you like me to know about you that I don't yet?"), (3, 'Which moment of ours has stayed with you the most?')]

# (frame file, slug, title, kind)
SCREENS = [
    ('AgeGate', 'age-gate', 'Age gate', 'phone'), ('Home', 'home', 'Home', 'phone'), ('World', 'world', 'World: GAMES', 'phone'),
    ('Pack', 'pack', 'Pack page', 'phone'), ('PlayQuestions', 'play-questions', 'Play: questions', 'phone'),
    ('ChoicePick', 'play-choice', 'Play: this or that', 'phone'), ('ChoicePass', 'play-pass', 'Play: pass the phone', 'phone'),
    ('ChoiceReveal', 'play-reveal', 'Play: reveal', 'phone'), ('Task', 'play-surprise-card', 'Play: surprise card', 'phone'),
    ('Guess', 'play-guess', 'Play: guess', 'phone'), ('Challenge', 'play-challenge', 'Play: challenge', 'phone'),
    ('Surprise', 'play-draw', 'Play: surprise draw', 'phone'), ('RoomIntro', 'room', 'Game Room: scenario', 'phone'),
    ('RoomPlay', 'room-play', 'Game Room: in play', 'phone'), ('Store', 'store', 'Store', 'phone'), ('Checkout', 'checkout', 'Checkout', 'phone'),
    ('MyGames', 'my-games', 'My games', 'phone'), ('Account', 'account', 'Account', 'phone'), ('SignIn', 'sign-in', 'Sign in', 'phone'),
    ('SignInCode', 'sign-in-code', 'Sign in: code', 'phone'), ('Install', 'install', 'Add to home screen', 'phone'),
    ('Journal', 'journal', 'Journal', 'phone'), ('Article', 'article', 'Journal article', 'phone'),
    ('HomeET', 'home-et', 'Home in Estonian', 'phone'), ('PackRU', 'pack-ru', 'Pack page in Russian', 'phone'),
    ('DesktopHome', 'desktop-home', 'Desktop: home', 'desk'), ('DesktopPack', 'desktop-pack', 'Desktop: pack page', 'desk'),
    ('AdminPack', 'admin', 'Admin: pack editor', 'desk'),
]
# Frame names on the canvas differ a little between the two directions.
A_NAMES = {'Home': 'Main', 'ChoicePick': 'PlayChoicePick', 'ChoicePass': 'PlayChoicePass', 'ChoiceReveal': 'PlayChoiceReveal',
           'Task': 'PlayChoiceSurprise', 'Guess': 'PlayGuess', 'Challenge': 'PlayChallenge', 'Surprise': 'PlaySurprise'}

OPTIONS = [
    {'id': 'mira', 'letter': 'A', 'name': 'Mira', 'tagline': 'Playing cards on velvet', 'ready': True, 'css': 'sg.css', 'prefix': '', 'root': 'ph'},
    {'id': 'juno', 'letter': 'B', 'name': 'Juno', 'tagline': 'Light in a dark room', 'ready': True, 'css': 'b.css', 'prefix': 'B', 'root': 'b'},
    {'id': 'tess', 'letter': 'C', 'name': 'Tess', 'tagline': 'A printed paper deck', 'ready': False, 'routes': 'TESS'},
    {'id': 'cleo', 'letter': 'D', 'name': 'Cleo', 'tagline': 'Black lacquer and light', 'ready': False, 'routes': 'CLEO'},
    # Iris is a second, dark look on the same prototype as Tess: the routes are the same.
    {'id': 'iris', 'letter': 'E', 'name': 'Iris', 'tagline': 'Oxblood silk after dark', 'ready': False, 'routes': 'TESS'},
    # Vera is built from frames and photos that stay private (materials/design-f, see build_private): the photos are
    # the owner's references. Without that folder the option shows as "on its way".
    {'id': 'vera', 'letter': 'F', 'name': 'Vera', 'tagline': 'Quiet red', 'ready': False, 'private': 'design-f', 'css': 'vera.css'},
]

# Designs made elsewhere are one page with hash routes. Each list maps the shared screen names (the slugs in
# SCREENS, plus 'cards') to that design's own address, so the reviewer can switch option and stay on the same screen.
ROUTES = {
    # Tess (and Iris, which uses this list too) opens in Estonian by default; ?lang=en keeps the comparison in one language.
    'TESS': [
        ('age-gate', '?lang=en#/age'), ('home', '?lang=en#/'), ('cards', '?lang=en#/cards'), ('world', '?lang=en#/world/games'),
        ('pack', '?lang=en#/pack/after-dark'), ('play-questions', '?lang=en#/play/first-spark'),
        ('play-choice', '?lang=en#/play/date-night-choices'), ('play-guess', '?lang=en#/play/how-well-do-you-know-me'),
        ('play-challenge', '?lang=en#/play/dare-a-little'), ('play-draw', '?lang=en#/play/surprise-draw'),
        ('room', '?lang=en#/room/starter-room/strangers-at-the-bar'), ('store', '?lang=en#/store'),
        ('checkout', '?lang=en#/checkout/after-dark'), ('my-games', '?lang=en#/my'), ('account', '?lang=en#/account'),
        ('sign-in', '?lang=en#/signin'), ('install', '?lang=en#/install'), ('journal', '?lang=en#/journal'),
        ('article', '?lang=en#/journal/why-questions-bring-you-closer'), ('home-et', '?lang=et#/'),
        ('pack-ru', '?lang=ru#/pack/after-dark'), ('admin', '?lang=en#/admin/after-dark'),
    ],
    'CLEO': [
        ('age-gate', '#/age'), ('home', '#/'), ('cards', '#/cards'), ('world', '#/world/games'), ('pack', '#/pack/after-dark'),
        ('play-questions', '#/play/questions'), ('play-choice', '#/play/this-or-that'), ('play-guess', '#/play/guess'),
        ('play-challenge', '#/play/challenge'), ('play-draw', '#/play/surprise'), ('room', '#/gameroom/strangers-at-the-bar'),
        ('room-play', '#/gameroom/strangers-at-the-bar?step=2'), ('store', '#/store'), ('my-games', '#/my-games'),
        ('account', '#/account'), ('sign-in', '#/sign-in'), ('install', '#/install'), ('journal', '#/journal'),
        ('article', '#/journal/why-questions-bring-you-closer'),
    ],
}


def frame_file(opt, frame):
    name = opt['prefix'] + frame if opt['prefix'] else A_NAMES.get(frame, frame)
    return os.path.join(CANVAS, name + '.dc.html'), name


def defaults(frame, opt):
    """Default state for the three frames the canvas made clickable."""
    i, lv = 3, CARDS[3][0]
    names = ['Light', 'Closer', 'Personal', 'Intimate', 'Deep']
    if frame == 'PlayQuestions':
        d = {'counter': '4 of 8', 'n': '4', 'text': CARDS[i][1], 'nextLabel': 'Next card', 'backOpacity': '1', 'level': str(lv),
             'depthLabel': 'Depth 2 of 5', 'ly': '260px', 'ld': '430px', 'pct': '50%',
             'levelName': ('Level %d of 5: %s' if opt['prefix'] else 'Level %d: %s') % (lv, names[lv - 1])}
        fills = {'segs': ''.join('<i class="%s"></i>' % ('on' if k <= i else '') for k in range(8)),
                 'depth': ''.join('<i class="%s"></i>' % ('on' if k < lv else '') for k in range(5)),
                 'ticks': ''.join('<i class="%s"></i>' % ('on' if k == lv - 1 else '') for k in range(5))}
        return d, fills
    if frame == 'MyGames':
        return {'isOwned': True, 'isFav': False, 'isRecent': False, 'selOwned': 'true', 'selFav': 'false', 'selRecent': 'false'}, {}
    if frame == 'Install':
        return {'isIos': True, 'isAndroid': False, 'selIos': 'true', 'selAndroid': 'false'}, {}
    return {}, {}


def convert(opt, frame, links):
    path, name = frame_file(opt, frame)
    if not os.path.exists(path):
        return None
    s = open(path, encoding='utf-8').read()
    css = re.search(r'<style>(.*?)</style>', s, re.S).group(1).replace('body{margin:0;background:#140b12}', '').strip()
    body = re.search(r'</helmet>\n(.*)\n</x-dc>', s, re.S).group(1)
    lang = re.search(r'<html lang="(\w+)"', s).group(1)
    size = re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}', s)
    w, h = int(size.group(1)), int(size.group(2))
    vals, fills = defaults(frame, opt)

    body = re.sub(r'<sc-for list="\{\{(\w+)\}\}"[^>]*>.*?</sc-for>', lambda m: fills.get(m.group(1), ''), body, flags=re.S)
    body = re.sub(r'<sc-if value="\{\{(\w+)\}\}"[^>]*>(.*?)</sc-if>',
                  lambda m: '<div class="if" data-if="%s"%s>%s</div>' % (m.group(1), '' if vals.get(m.group(1)) else ' hidden', m.group(2)), body, flags=re.S)
    body = re.sub(r' onClick="\{\{(\w+)\}\}"', r' data-act="\1"', body)
    body = re.sub(r' disabled="\{\{\w+\}\}"', '', body)
    fill = lambda m: str(vals.get(m.group(1), ''))
    body = re.sub(r'="([^"]*\{\{\w+\}\}[^"]*)"', lambda m: '="%s"' % re.sub(r'\{\{(\w+)\}\}', fill, m.group(1)), body)
    body = re.sub(r'\{\{(\w+)\}\}', lambda m: '<span data-h="%s">%s</span>' % (m.group(1), vals.get(m.group(1), '')), body)
    # links between frames become links between pages
    body = re.sub(r'href="(\w+)\.dc\.html"', lambda m: 'href="%s"' % links.get(m.group(1), '#'), body)
    # the root keeps its width; phone screens fill the viewport instead of a fixed height
    proto = {'PlayQuestions': 'questions'}.get(frame, '')
    def root(m):
        cls = m.group(1)
        if w == 390:
            return '<div class="%s%s"%s%s style="width: 390px">' % (cls, ' is-screen' if h == 844 else '', m.group(2), ' data-proto="%s"' % proto if proto else '')
        return '<div class="%s fit"%s style="width: %dpx; height: %dpx">' % (cls, m.group(2), w, h)
    body = re.sub(r'^<div class="([^"]+)"([^>]*?) style="width: \d+px; height: \d+px">', root, body, count=1)
    return {'css': css, 'body': body, 'lang': lang, 'w': w, 'h': h}


def live_screens(opt, out):
    """Cuts the phone frames into fragments for the one-page live prototype (screens.js)."""
    links = {frame_file(opt, f)[1]: '#/' + slug for f, slug, t, k in SCREENS}
    data, listing = {}, []
    for frame, slug, title, kind in SCREENS:
        if kind != 'phone' or slug in ('home-et', 'pack-ru'):
            continue
        c = convert(opt, frame, links)
        m = re.match(r'<div class="([^"]+)"([^>]*)>\n?(.*)</div>\s*$', c['body'], re.S)
        world, depth = re.search(r'data-world="(\w+)"', m.group(2)), re.search(r'data-depth="(\w+)"', m.group(2))
        data[slug] = {'cls': m.group(1), 'world': world.group(1) if world else '', 'depth': depth.group(1) if depth else '', 'title': title, 'html': m.group(3)}
        listing.append({'slug': slug, 'title': title, 'kind': 'phone', 'href': '%s/index.html#/%s' % (opt['id'], slug)})
    # Screens the live prototype builds itself (no frame on the canvas): listed, so the review bar can open them.
    listing.insert(2, {'slug': 'cards', 'title': 'Cards: the six decks', 'kind': 'phone', 'href': '%s/index.html#/cards' % opt['id']})
    js = 'window.JUNO_SCREENS = %s;\n' % json.dumps(data, ensure_ascii=False)
    open(os.path.join(out, 'screens.js'), 'w', encoding='utf-8', newline='\n').write(js)
    return listing


PAGE = """<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="{viewport}">
<meta name="robots" content="noindex, nofollow">
<title>SASSYGAME design option {name}: {title}</title>
{fonts}
<link rel="stylesheet" href="{css}">
<link rel="stylesheet" href="../proto.css">
{extra}{fxhead}</head>
<body class="proto proto--{kind}" data-option="{opt}" data-screen="{slug}">
{body}
<script src="../options.js"></script>
<script src="../bar.js"></script>
<script src="../proto.js"></script>
{fxtail}</body>
</html>
"""


def fx_tags(opt_id, root='../'):
    """The motion layer of one option: its stylesheet and scripts, or nothing when the option has none (./fx/<id>.js)."""
    fx = os.path.join(HERE, 'fx')
    if not os.path.exists(os.path.join(fx, opt_id + '.js')):
        return '', ''
    # The stamp changes when a layer file changes, so a browser never keeps an old layer.
    stamp = int(max(os.path.getmtime(os.path.join(fx, n)) for n in ('core.js', opt_id + '.js', opt_id + '.css')))
    head = '<link rel="stylesheet" href="%sfx/%s.css?v=%d">\n' % (root, opt_id, stamp)
    tail = '<script defer src="%sfx/core.js?v=%d"></script>\n<script defer src="%sfx/%s.js?v=%d"></script>\n' % (root, stamp, root, opt_id, stamp)
    return head, tail


# Link previews (Telegram, WhatsApp, iMessage …): every page gets Open Graph tags and the share picture (./og).
# Chat apps want absolute addresses, and the site's address stays out of the repository (it is public), so it is
# read from SG_SITE_URL or from materials/design-site-url.txt, which is never committed. Without either, the
# tags use relative addresses, which some apps ignore.
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SHARE = {'path': 'og/share.jpg', 'width': 1200, 'height': 630}


def site_url():
    url = os.environ.get('SG_SITE_URL', '').strip()
    p = os.path.join(ROOT, 'materials', 'design-site-url.txt')
    if not url and os.path.exists(p):
        url = open(p, encoding='utf-8').read().strip()
    return url.rstrip('/')


def add_previews(base):
    """Puts the link-preview tags in the <head> of every page of the built site that has none yet."""
    attr = lambda s: s.replace('&', '&amp;').replace('"', '&quot;').replace('&amp;amp;', '&amp;')
    names = {o['id']: o for o in OPTIONS}
    count = 0
    for folder, dirs, files in os.walk(SITE):
        for n in files:
            if not n.endswith('.html'):
                continue
            p = os.path.join(folder, n)
            h = open(p, encoding='utf-8').read()
            if '</head>' not in h or 'property="og:image"' in h:
                continue
            rel = os.path.relpath(p, SITE).replace(os.sep, '/')
            opt = names.get(rel.split('/')[0]) if '/' in rel else None
            own = re.search(r'<title>([^<]*)</title>', h)
            if not opt:
                title, desc = 'SASSYGAME: design options', 'Six design directions for SASSYGAME, side by side. Open one on your phone or compare them all.'
            else:
                title = own.group(1) if own and own.group(1).startswith('SASSYGAME design option') else 'SASSYGAME design option ' + opt['name']
                desc = '%s: %s. One of six design directions for SASSYGAME.' % (opt['name'], opt['tagline'].lower() if opt['tagline'] else 'a design direction')
            page = base + '/' + (rel[:-len('index.html')] if rel.endswith('index.html') else rel)
            image = base + '/' + SHARE['path'] if base else ('../' * rel.count('/')) + SHARE['path']
            tags = [('name', 'description', desc), ('property', 'og:type', 'website'), ('property', 'og:site_name', 'SASSYGAME'),
                    ('property', 'og:title', title), ('property', 'og:description', desc), ('property', 'og:image', image),
                    ('property', 'og:image:width', str(SHARE['width'])), ('property', 'og:image:height', str(SHARE['height'])),
                    ('property', 'og:image:alt', 'SASSYGAME'), ('name', 'twitter:card', 'summary_large_image')]
            if base:
                tags.insert(4, ('property', 'og:url', page))
            if re.search(r'<meta name="description"', h):
                tags = tags[1:]
            block = ''.join('<meta %s="%s" content="%s">\n' % (k, v, attr(c)) for k, v, c in tags)
            open(p, 'w', encoding='utf-8', newline='\n').write(h.replace('</head>', block + '</head>', 1))
            count += 1
    return count


def has_route(folder, name):
    # True when a design made elsewhere has the hash route #/<name>: the route is written in its pages or scripts.
    route = re.compile(r'''['"`#]/%s(?![\w-])''' % re.escape(name))
    for base, dirs, files in os.walk(folder):
        for n in files:
            if n.lower().endswith(('.html', '.js', '.mjs')) and n not in ('bar.js', 'options.js'):
                try:
                    if route.search(open(os.path.join(base, n), encoding='utf-8', errors='ignore').read()):
                        return True
                except OSError:
                    pass
    return False


# Option F (Vera). Its frames, stylesheet and photos live in materials/design-f, which is never committed:
#   canvas/     the frames (*.dc.html) and vera.css, as they are on the design canvas
#   img/        the photos the frames use
#   blobs.json  canvas picture id -> file name in img/
# The built pages go to site/vera/, which is ignored by git for the same reason.
F_FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
           '<link href="https://fonts.googleapis.com/css2?family=Onest:wght@300;400;500;600;700&amp;family=Oswald:wght@500;600&amp;display=swap" rel="stylesheet">')
F_SCREENS = [
    ('VeraWelcome', 'age-gate', 'Welcome and age', 'phone'), ('VeraHome', 'home', 'Home', 'phone'),
    ('VeraQuestions', 'world', 'World: questions', 'phone'), ('VeraPack', 'pack', 'Pack page', 'phone'),
    ('VeraPlayQuestion', 'play-questions', 'Play: questions', 'phone'), ('VeraChoice', 'play-choice', 'Play: this or that', 'phone'),
    ('VeraSurprise', 'play-draw', 'Play: surprise', 'phone'), ('VeraRoom', 'room', 'Game Room: scenarios', 'phone'),
    ('VeraRoomPlay', 'room-play', 'Game Room: in play', 'phone'), ('VeraStore', 'store', 'Store', 'phone'),
    ('VeraSystem', 'system', 'Colour, type, photos and parts', 'desk'),
]
# Where the links of each frame lead: (words in the link, screen). The first rule whose words are in the link's
# text or label wins; a rule starting with "=" must match the whole text (the tab bar). Other links stay put.
F_TABS = [('=Mängi', 'home'), ('=Pakid', 'store')]
F_LINKS = {
    'VeraWelcome': [('Olen 18+', 'home'), ('Mul on konto', 'home')],
    'VeraHome': [('avaleht', 'home'), ('Kõik mängupakid', 'store'), ('Turvaline algus', 'world'), ('Väljakutsed', 'play-choice'),
                 ('Mängutuba', 'room'), ('kaart 8 / 40', 'play-questions')] + F_TABS,
    'VeraStore': [('avaleht', 'home'), ('Kõik mängupakid', 'store'), ('Pussypedia', 'pack'), ('Vaata lähemalt', 'pack'),
                  ('Esimene säde', 'world'), ('Sügavamale', 'world'), ('Kas eelistaksid', 'play-choice'), ('Pimesi', 'room')] + F_TABS,
    'VeraQuestions': [('Tagasi', 'home'), ('Esimene säde', 'play-questions'), ('Sügavamale', 'store'), ('Pussypedia', 'pack'),
                      ('Alusta', 'play-questions')],
    'VeraPack': [('Tagasi', 'store')],
    'VeraPlayQuestion': [('Lõpeta mäng', 'world')],
    'VeraChoice': [('Lõpeta mäng', 'home'), ('Anna telefon', 'play-draw')],
    'VeraSurprise': [('Lõpeta mäng', 'home'), ('Tehtud', 'home')],
    'VeraRoom': [('Tagasi', 'home'), ('Pimesi', 'room-play'), ('Võõras', 'room-play'), ('Sisene', 'room-play')],
    'VeraRoomPlay': [('Sulge stsenaarium', 'room'), ('Stopp', 'room')],
}


def link_frame(body, rules):
    import html as H
    def one(m):
        label = re.search(r'aria-label="([^"]*)"', m.group(1))
        text = re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', m.group(2)))).replace('\u00ad', '').strip()
        said = ((label.group(1) + ' ') if label else '') + text
        for words, slug in rules:
            if (text == words[1:]) if words.startswith('=') else (words in said):
                return m.group(0).replace('href="#"', 'href="%s.html"' % slug, 1)
        return m.group(0)
    return re.sub(r'<a ([^>]*href="#"[^>]*)>(.*?)</a>', one, body, flags=re.S)


def build_private(opt, entry):
    """Builds option F from materials/design-f into site/vera. Returns False when the private folder is missing."""
    src = os.path.join(ROOT, 'materials', opt['private'])
    if not os.path.exists(os.path.join(src, 'blobs.json')):
        return False
    out = os.path.join(SITE, opt['id'])
    os.makedirs(os.path.join(out, 'img'), exist_ok=True)
    blobs = json.load(open(os.path.join(src, 'blobs.json'), encoding='utf-8'))
    # Only the pictures the screens use: retired ones stay in materials and on the canvas, not in the build.
    used = set()
    for frame, slug, title, kind in F_SCREENS:
        used.update(re.findall(r'/_blob/([0-9a-f]{32})', open(os.path.join(src, 'canvas', frame + '.dc.html'), encoding='utf-8').read()))
    for name in sorted({blobs[b] for b in used}):
        shutil.copy(os.path.join(src, 'img', name), os.path.join(out, 'img', name))
    shutil.copy(os.path.join(src, 'canvas', opt['css']), os.path.join(out, opt['css']))
    for frame, slug, title, kind in F_SCREENS:
        s = open(os.path.join(src, 'canvas', frame + '.dc.html'), encoding='utf-8').read()
        css = re.search(r'<style>(.*?)</style>', s, re.S).group(1).strip()
        body = re.search(r'</helmet>\n(.*)\n</x-dc>', s, re.S).group(1)
        lang = re.search(r'<html lang="(\w+)"', s).group(1)
        size = re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}', s)
        w, h = int(size.group(1)), int(size.group(2))
        body = re.sub(r'/_blob/([0-9a-f]{32})', lambda m: 'img/' + blobs[m.group(1)], body)
        body = link_frame(body, F_LINKS.get(frame, []))
        # The root may carry more style after its size (the tokens board has a padding): keep it.
        def root(m):
            rest = m.group(3).strip()
            if w == 390:
                return '<div class="%s%s"%s style="width: 390px%s">' % (m.group(1), ' is-screen' if h == 844 else '', m.group(2), '; ' + rest if rest else '')
            return '<div class="%s fit"%s style="width: %dpx; height: %dpx%s">' % (m.group(1), m.group(2), w, h, '; ' + rest if rest else '')
        body = re.sub(r'^<div class="([^"]+)"([^>]*?) style="width: \d+px; height: \d+px;?([^"]*)">', root, body, count=1)
        html = PAGE.format(fxhead='', fxtail='', lang=lang, viewport='width=390, viewport-fit=cover' if kind == 'phone' else 'width=1440',
                           name=opt['name'], title=title, fonts=F_FONTS, css=opt['css'], kind=kind, opt=opt['id'], slug=slug,
                           extra='<style>%s</style>\n' % css if css else '', body=body)
        open(os.path.join(out, slug + '.html'), 'w', encoding='utf-8', newline='\n').write(html)
        entry['screens'].append({'slug': slug, 'title': title, 'kind': kind, 'href': '%s/%s.html' % (opt['id'], slug)})
    entry['ready'] = True
    return True


def build():
    # Files are written over the old ones; nothing is deleted. Remove a retired page from ../site by hand.
    os.makedirs(SITE, exist_ok=True)
    data = []
    for opt in OPTIONS:
        entry = {k: opt[k] for k in ('id', 'letter', 'name', 'tagline', 'ready')}
        entry['screens'] = []
        if opt.get('private'):
            build_private(opt, entry)
        elif opt['ready']:
            out = os.path.join(SITE, opt['id'])
            os.makedirs(out, exist_ok=True)
            shutil.copy(os.path.join(CANVAS, opt['css']), os.path.join(out, opt['css']))
            links = {}
            for frame, slug, title, kind in SCREENS:
                links[frame_file(opt, frame)[1]] = slug + '.html'
            # The motion layer goes on Mira's own pages. Juno's live prototype links its layer itself (juno/index.html);
            # its still frames and the admin board stay as drawn.
            fxhead, fxtail = fx_tags(opt['id']) if opt['id'] == 'mira' else ('', '')
            for frame, slug, title, kind in SCREENS:
                c = convert(opt, frame, links)
                if not c:
                    continue
                on = slug != 'admin'
                html = PAGE.format(fxhead=fxhead if on else '', fxtail=fxtail if on else '', lang=c['lang'], viewport='width=390, viewport-fit=cover' if kind == 'phone' else 'width=1440',
                                   name=opt['name'], title=title, fonts=FONTS, css=opt['css'], kind=kind, opt=opt['id'], slug=slug,
                                   extra='<style>%s</style>\n' % c['css'] if c['css'] else '', body=c['body'])
                open(os.path.join(out, slug + '.html'), 'w', encoding='utf-8', newline='\n').write(html)
                entry['screens'].append({'slug': slug, 'title': title, 'kind': kind, 'href': '%s/%s.html' % (opt['id'], slug)})
            live = os.path.join(HERE, opt['id'])
            if os.path.exists(os.path.join(live, 'index.html')):   # this option has a live prototype
                shutil.copytree(live, out, dirs_exist_ok=True)
                entry['screens'] = live_screens(opt, out) + [x for x in entry['screens'] if x['kind'] == 'desk' or x['slug'] in ('home-et', 'pack-ru')]
        ext = os.path.join(HERE, opt['id'])
        if not opt.get('css') and not opt.get('private') and os.path.exists(os.path.join(ext, 'index.html')):
            # A design made elsewhere, dropped in as a static folder: copy it, add the review bar, list it.
            out = os.path.join(SITE, opt['id'])
            shutil.copytree(ext, out, dirs_exist_ok=True)
            p = os.path.join(out, 'index.html')
            h = open(p, encoding='utf-8').read()
            if 'bar.js' not in h:
                h = re.sub(r'<body([^>]*)>', lambda m: '<body%s data-option="%s" data-screen="home" data-root="../">' % (m.group(1), opt['id']), h, count=1)
                h = h.replace('</body>', '<script src="../options.js"></script>\n<script src="../bar.js"></script>\n</body>')
                fxhead, fxtail = fx_tags(opt['id'])
                h = h.replace('</head>', fxhead + '</head>', 1).replace('</body>', fxtail + '</body>')
                open(p, 'w', encoding='utf-8', newline='\n').write(h)
            entry['ready'] = True
            entry['ext'] = True   # the review bar follows this design's hash routes
            entry['tagline'] = '' if opt['tagline'] == 'On its way' else opt['tagline']
            entry['screens'] = [{'slug': 'home', 'title': 'Home', 'kind': 'phone', 'href': opt['id'] + '/index.html'}]
            if opt.get('routes'):
                known = {slug: (title, kind) for f, slug, title, kind in SCREENS}
                known['cards'] = ('Cards', 'phone')
                entry['screens'] = [{'slug': slug, 'title': known[slug][0], 'kind': known[slug][1], 'href': '%s/index.html%s' % (opt['id'], where)}
                                    for slug, where in ROUTES[opt['routes']]]
            elif has_route(out, 'cards'):
                # The brief asks every design for a card gallery at #/cards. Listing it under the same slug as
                # Juno's lets the reviewer switch option and stay on the cards.
                entry['screens'].append({'slug': 'cards', 'title': 'Cards', 'kind': 'phone', 'href': opt['id'] + '/index.html#/cards'})
        data.append(entry)
    for n in os.listdir(os.path.join(HERE, 'hub')):
        if APP and n in APP_SKIP:
            continue
        shutil.copy(os.path.join(HERE, 'hub', n), os.path.join(SITE, n))
    if APP:
        # /design is rewritten to /design/index.html, so the overview's relative links need a base.
        p = os.path.join(SITE, 'index.html')
        h = open(p, encoding='utf-8').read()
        if '<base ' not in h:
            open(p, 'w', encoding='utf-8', newline='\n').write(h.replace('<head>', '<head>\n<base href="/design/">', 1))
    else:
        # The comment button's server side: a Vercel Function that passes a comment on to Telegram (./api).
        shutil.copytree(os.path.join(HERE, 'api'), os.path.join(SITE, 'api'), dirs_exist_ok=True)
    # The motion layers (./fx): one stylesheet and one script per option, plus the shared core.
    if os.path.isdir(os.path.join(HERE, 'fx')):
        shutil.copytree(os.path.join(HERE, 'fx'), os.path.join(SITE, 'fx'), dirs_exist_ok=True)
    # Juno's page names its layer with the marks <!--fx-head--> and <!--fx-tail-->.
    p = os.path.join(SITE, 'juno', 'index.html')
    if os.path.exists(p):
        h = open(p, encoding='utf-8').read()
        fxhead, fxtail = fx_tags('juno')
        open(p, 'w', encoding='utf-8', newline='\n').write(h.replace('<!--fx-head-->\n', fxhead).replace('<!--fx-tail-->\n', fxtail))
    js = 'window.SG_CARDS = %s;\nwindow.SG_OPTIONS = %s;\n' % (json.dumps(CARDS, ensure_ascii=False), json.dumps(data, ensure_ascii=False, indent=1))
    if APP:
        js += 'window.SG_FEEDBACK_API = %s;\n' % json.dumps(APP_FEEDBACK_API)
    open(os.path.join(SITE, 'options.js'), 'w', encoding='utf-8', newline='\n').write(js)
    print('built', sum(len(o['screens']) for o in data), 'screens for', [o['name'] for o in data if o['ready']], 'into', SITE)
    if APP:
        return   # behind the gate; the app has its own link previews
    # Link previews: the picture, then the tags on every page.
    shutil.copytree(os.path.join(HERE, 'og'), os.path.join(SITE, 'og'), dirs_exist_ok=True)
    base = site_url()
    tagged = add_previews(base)
    print('link previews on %d pages%s' % (tagged, '' if base else ' (relative addresses: set SG_SITE_URL or materials/design-site-url.txt)'))


if __name__ == '__main__':
    build()
