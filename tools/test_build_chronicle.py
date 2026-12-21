"""python -m unittest tools/test_build_chronicle.py"""
import io, json, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import build_chronicle
from build_chronicle import (PRIVATE, PUBLIC, SEALED, clean, combine, image_files, image_name, merge, read_images,
                             read_ledger, read_record, save_image, snapshot, to_kst)


def base():
    entry = {'id': 'old', 's': 'sn', 't': '2026-09-26T18:29', 'cf': 'x', 'b': '', 'c': '', 'n': 3, 'bd': '옛글'}
    return {'v': 1, 'gen': 'x', 'gate': {}, 'topics': [], 'wh': {'k': 1}, 'heat': {'2026-09-26': 1},
            'stats': {'n': 1, 'sealed': 0, 'src': {'sn': 1}, 'chars': 3, 'first': entry['t'], 'last': entry['t'], 'imgs': 7},
            'entries': [entry]}


def record(**over):
    return {'id': 'page-1', 'title': '제목', 'text': '본문', 'blog': PUBLIC, 'type': '메모', 'status': 'synced',
            'when': '2026-10-01T01:00:00.000Z', 'ledgers': ['L'], 'archived': False, **over}


LEDGERS = {'L': {'title': '260925', 'blog': '', 'tags': ['메모']}}


def png():
    from PIL import Image
    raw = io.BytesIO()
    Image.new('RGB', (4, 4)).save(raw, 'PNG')
    return raw.getvalue()


def wiki_record(root, name, text, files=()):
    """root/기록/<name>.md와 root/<첨부 파일>을 만들고 읽은 기록을 돌려준다"""
    for rel, data in dict(files).items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_bytes(data)
    (root / '기록').mkdir(parents=True, exist_ok=True)
    path = root / '기록' / f'{name}.md'
    path.write_text(text, encoding='utf-8')
    return read_record(path)


def build(*records, ledgers=LEDGERS, body=lambda r: '', images=lambda r: []):
    return merge(base(), list(records), ledgers, body, images)


PIC = ['img/dc/abc.webp', 10, 20]


class Images(unittest.TestCase):
    def test_image_only_memo_comes_in_with_picture(self):
        got = build(record(title='a.png', text='(그림)'), images=lambda r: [PIC])
        last = got['entries'][-1]
        self.assertEqual((last['im'], last['bd']), ([PIC], ''))
        self.assertEqual(got['stats']['imgs'], 8)

    def test_cut_image_title_falls_back(self):
        got = build(record(title='![image0.png](', text='(그림)'), images=lambda r: [PIC])['entries'][-1]
        self.assertEqual(got['ti'], '(그림)')

    def test_unapproved_image_is_held(self):
        with tempfile.TemporaryDirectory() as tmp:
            rec = wiki_record(Path(tmp), 'a', '---\n"원문": "x"\n---\n# a\n\n![p](../첨부/1/p.png)\n', {'첨부/1/p.png': png()})
            with mock.patch('build_chronicle.save_image', side_effect=AssertionError('실으면 안 된다')):
                self.assertEqual(read_images(rec, ok=set()), [])

    def test_approved_image_is_saved(self):
        with tempfile.TemporaryDirectory() as tmp:
            rec = wiki_record(Path(tmp), 'a', '---\n---\n# a\n\n![p](../첨부/1/p.png)\n', {'첨부/1/p.png': png()})
            name = image_name(Path(tmp) / '첨부/1/p.png')
            with mock.patch('build_chronicle.IMG_DIR', Path(tmp) / 'out'):
                got = read_images(rec, ok={name})
            self.assertEqual(got[0][0], f'img/dc/{name}')

    def test_placeholder_is_dropped_from_text(self):
        got = build(record(text='말\n(그림)'), images=lambda r: [PIC])['entries'][-1]
        self.assertEqual(got['bd'], '말')

    def test_sealed_and_private_pictures_are_never_read(self):
        def images(r):
            raise AssertionError('읽으면 안 된다')
        got = build(record(blog=SEALED), record(id='p2', blog=PRIVATE), images=images)
        self.assertNotIn('im', got['entries'][-1])

    def test_only_local_image_files_are_taken(self):
        with tempfile.TemporaryDirectory() as tmp:
            body = ('---\n---\n# a\n\n![a](../첨부/1/a.png)\n![b](https://cdn.discordapp.com/b.png)\n'
                    '![c](../첨부/1/c.pdf)\n![d](../첨부/1/없음.png)\n![e](../첨부/1/%EA%B0%80.png)\n')
            rec = wiki_record(Path(tmp), 'a', body, {'첨부/1/a.png': png(), '첨부/1/c.pdf': b'x', '첨부/1/가.png': png()})
            self.assertEqual([p.name for p in image_files(rec)], ['a.png', '가.png'])

    def test_saved_as_small_webp(self):
        from PIL import Image
        raw = io.BytesIO()
        Image.new('P', (3000, 1500)).save(raw, 'PNG')
        with tempfile.TemporaryDirectory() as tmp, mock.patch('build_chronicle.IMG_DIR', Path(tmp)):
            path, w, h = save_image('abc.webp', raw.getvalue())
            self.assertEqual((w, h), (1000, 500))
            self.assertTrue((Path(tmp) / Path(path).name).exists())
            self.assertTrue(path.startswith('img/dc/') and path.endswith('.webp'))


class Gate(unittest.TestCase):
    def test_image_title_drops_signed_link(self):
        img = '![a.png](https://cdn.discordapp.com/attachments/1/2/a.png?ex=1&hm=2)'
        got = build(record(title=img[:80], text=img + '\n밑에 쓴 말'))['entries'][-1]
        self.assertEqual(got['ti'], '밑에 쓴 말')
        self.assertNotIn('discordapp', json.dumps(got, ensure_ascii=False))

    def test_image_only_memo_is_left_out(self):
        img = '![a.png](https://cdn.discordapp.com/attachments/1/2/a.png?ex=1&hm=2)'
        self.assertEqual(len(build(record(title=img[:80], text=img))['entries']), 1)

    def test_secret_looking_memo_is_left_out(self):
        for text in ('컴퓨터 비번 2514', 'id abc\npassword xyz', '결제비밀번호', 'recovery key 12 words'):
            self.assertEqual(len(build(record(blog='', when='2026-11-10T01:00:00.000Z', text=text))['entries']), 1, text)
        self.assertEqual(len(build(record(title='비번 메모', text='x'))['entries']), 1)

    def test_memo_on_password_board_is_left_out(self):
        got = build(record(text='aws인가'), ledgers={'L': dict(LEDGERS['L'], title='261001 비밀번호')})
        self.assertEqual(len(got['entries']), 1)

    def test_secret_word_in_body_is_caught(self):
        self.assertEqual(len(build(record(text='평범'), body=lambda r: 'API_KEY=1')['entries']), 1)

    def test_blank_before_default_stays_private(self):
        self.assertEqual(len(build(record(blog=''))['entries']), 1)

    def test_blank_is_public_from_default(self):
        got = build(record(blog='', when='2026-11-04T15:00:00.000Z'))
        self.assertEqual(got['entries'][-1]['bd'], '본문')

    def test_date_only_counts_from_default(self):
        self.assertEqual(len(build(record(blog='', when='2026-11-05'))['entries']), 2)

    def test_private_mark_beats_default(self):
        self.assertEqual(len(build(record(blog=PRIVATE, when='2026-11-05T01:00:00.000Z'))['entries']), 1)

    def test_private_board_beats_default(self):
        got = build(record(blog='', when='2026-11-05T01:00:00.000Z'), ledgers={'L': dict(LEDGERS['L'], blog=PRIVATE)})
        self.assertEqual(len(got['entries']), 1)

    def test_unknown_value_stays_private(self):
        self.assertEqual(len(build(record(blog='공개할까'))['entries']), 1)

    def test_board_mark_is_inherited(self):
        got = build(record(blog=''), ledgers={'L': dict(LEDGERS['L'], blog=PUBLIC)})
        self.assertEqual(got['entries'][-1]['bd'], '본문')

    def test_record_mark_beats_board(self):
        got = build(record(blog=SEALED), ledgers={'L': dict(LEDGERS['L'], blog=PUBLIC)})
        self.assertIn('z', got['entries'][-1])

    def test_before_cutoff_belongs_to_snapshot(self):
        self.assertEqual(len(build(record(when='2026-09-26T14:59:00.000Z'))['entries']), 1)

    def test_cutoff_is_in_kst(self):
        self.assertEqual(len(build(record(when='2026-09-26T15:00:00.000Z'))['entries']), 2)

    def test_deleted_and_archived_are_dropped(self):
        self.assertEqual(len(build(record(status='deleted_on_discord'))['entries']), 1)
        self.assertEqual(len(build(record(archived=True))['entries']), 1)

    def test_private_body_is_never_read(self):
        def body(r):
            raise AssertionError('읽으면 안 된다')
        build(record(blog=''), body=body)


class Sealed(unittest.TestCase):
    def test_nothing_but_size_leaks(self):
        got = build(record(blog=SEALED, title='비밀 제목', text='비밀 본문'))['entries'][-1]
        self.assertNotIn('비밀', str(got))
        self.assertEqual(got['n'], 5)


class Merge(unittest.TestCase):
    def test_snapshot_is_untouched(self):
        got = build(record())
        self.assertEqual(got['entries'][0], base()['entries'][0])
        self.assertEqual((got['wh'], got['gate'], got['stats']['imgs']), ({'k': 1}, {}, 7))

    def test_stats_follow_entries(self):
        got = build(record(), record(id='page-2', blog=SEALED, when='2026-10-02T01:00:00.000Z'))
        self.assertEqual(got['stats']['n'], 3)
        self.assertEqual(got['stats']['sealed'], 1)
        self.assertEqual(got['stats']['src'], {'sn': 1, 'dc': 2})
        self.assertEqual(got['stats']['chars'], 3 + 2 + 2)
        self.assertEqual(got['stats']['last'], '2026-10-02T10:00')
        self.assertEqual(got['heat']['2026-10-01'], 1)

    def test_id_is_stable_between_builds(self):
        self.assertEqual(build(record())['entries'][-1]['id'], build(record())['entries'][-1]['id'])

    def test_empty_after_cleaning_is_skipped(self):
        self.assertEqual(len(build(record(text='![a](https://x/y.png)'))['entries']), 1)

    def test_body_comes_from_page_too(self):
        got = build(record(text='앞'), body=lambda r: '뒤')
        self.assertEqual(got['entries'][-1]['bd'], '앞\n\n뒤')


class Text(unittest.TestCase):
    def test_combine_rules(self):
        self.assertEqual(combine('같은 글', '같은  글'), '같은 글')
        self.assertEqual(combine('짧은', '짧은 글 더'), '짧은 글 더')
        self.assertEqual(combine('', '뒤'), '뒤')

    def test_signed_urls_are_removed(self):
        text = clean('앞 https://cdn.discordapp.com/a/b.png?ex=1&hm=2 뒤 https://prod-files.s3.us-west-2.amazonaws.com/x?sig=1')
        self.assertNotIn('http', text)

    def test_time(self):
        self.assertEqual(to_kst('2026-10-01T15:30:00.000Z'), '2026-10-02T00:30')
        self.assertEqual(to_kst('2026-10-01'), '2026-10-01T00:00')


class Read(unittest.TestCase):
    def test_record_from_wiki_file(self):
        text = ('---\nnotion_id: 40e4b985221681d4970ed04332061e63\n"쇠판": ["[[261011 판]]", "[[클 (24188b)]]"]\n'
                '"기록일": "2026-10-10T16:57:00.000+00:00"\n"원문": "통상"\n"sync_status": "synced"\n"블로그": "공개"\n'
                '"유형": "메모"\n---\n\n# 통상 (55bb8c)\n\n통상\n\n둘째 줄\n')
        with tempfile.TemporaryDirectory() as tmp:
            got = wiki_record(Path(tmp), '통상', text)
        self.assertEqual(got['id'], '40e4b985-2216-81d4-970e-d04332061e63')
        self.assertEqual((got['title'], got['text'], got['blog'], got['type']), ('통상', '통상', PUBLIC, '메모'))
        self.assertEqual(got['ledgers'], ['261011 판', '클 (24188b)'])
        self.assertEqual(got['body'], '통상\n\n둘째 줄')
        self.assertEqual(to_kst(got['when']), '2026-10-11T01:57')

    def test_new_record_without_notion_uses_discord_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            got = wiki_record(Path(tmp), 'x', '---\n"discord_message_id": "155"\n"기록일": "2026-12-23"\n---\n# x\n')
        self.assertEqual((got['id'], got['blog']), ('discord:155', ''))

    def test_board_name_drops_duplicate_mark(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / '260325 (24188b).md').write_text('---\n"discord_tags": ["메모"]\n---\n# 260325\n', encoding='utf-8')
            got = read_ledger(Path(tmp) / '260325 (24188b).md')
        self.assertEqual((got['title'], got['tags'], got['blog']), ('260325', ['메모'], ''))

    def test_date_range_uses_start(self):
        self.assertEqual(to_kst('2026-08-31 → 2026-09-08'), '2026-08-31T00:00')

    def test_wiki_links_become_text(self):
        self.assertEqual(clean('참고: [[원문 보관 — 대화]], [[a|보이는 말]]'), '참고: 원문 보관 — 대화, 보이는 말')


class Rebuild(unittest.TestCase):
    def test_running_twice_gives_same_result(self):
        once = build(record(), images=lambda r: [PIC])
        again = merge(snapshot(once), [record()], LEDGERS, lambda r: '', lambda r: [PIC])
        self.assertEqual(once['entries'], again['entries'])
        self.assertEqual(once['stats']['imgs'], again['stats']['imgs'])

    def test_snapshot_keeps_old_discord_memos(self):
        data = base()
        data['entries'].append({'id': 'd', 's': 'dc', 't': '2026-09-20T00:00', 'n': 1})
        self.assertEqual(len(snapshot(data)['entries']), 2)


if __name__ == '__main__':
    unittest.main()
