import json
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from session_report import publish_staged

SCRIPT = Path(__file__).with_name('session_report.py').resolve()
FIXTURE = 'group,minutes\nStudio,25\nLibrary,15\nStudio,20\nLibrary,10\n'


class ReporterTests(unittest.TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.folder = Path(workspace.name)
        self.source = self.folder / 'sessions.csv'
        self.output = self.folder / 'report.json'
        self.source.write_text(FIXTURE, encoding='utf-8')

    def command(self, *flags):
        return subprocess.run(
            [sys.executable, str(SCRIPT), str(self.source), str(self.output), *flags],
            capture_output=True, encoding='utf-8', timeout=10,
        )

    def test_preview(self):
        result = self.command('--dry-run')
        self.assertEqual(result.returncode, 0)
        self.assertFalse(self.output.exists())
        self.assertEqual(json.loads(result.stdout)['total_minutes'], 70)

    def test_valid_report_and_repeat(self):
        self.assertEqual(self.command().returncode, 0)
        first = self.output.read_bytes()
        self.assertEqual(json.loads(first), {
            'session_count': 4, 'total_minutes': 70,
            'minutes_by_group': {'Library': 25, 'Studio': 45},
        })
        result = self.command()
        self.assertEqual(result.returncode, 0)
        self.assertIn('unchanged', result.stderr)
        self.assertEqual(self.output.read_bytes(), first)

    def test_invalid_input_leaves_no_report(self):
        self.source.write_text('group,minutes\nLibrary,late\n', encoding='utf-8')
        result = self.command()
        self.assertEqual(result.returncode, 2)
        self.assertIn('line 2', result.stderr)
        self.assertFalse(self.output.exists())

    def test_existing_different_report_is_protected(self):
        self.output.write_bytes(b'keep this file')
        result = self.command()
        self.assertEqual(result.returncode, 2)
        self.assertIn('different report', result.stderr)
        self.assertEqual(self.output.read_bytes(), b'keep this file')

    def test_two_different_reports_cannot_overwrite_each_other(self):
        alternate = self.folder / 'alternate.csv'
        alternate.write_text('group,minutes\nWorkshop,30\n', encoding='utf-8')

        def run_for(source):
            return subprocess.run(
                [sys.executable, str(SCRIPT), str(source), str(self.output)],
                capture_output=True, encoding='utf-8', timeout=10,
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            first, second = pool.map(run_for, [self.source, alternate])
        self.assertEqual(sorted([first.returncode, second.returncode]), [0, 2])
        self.assertIn('created', (first if first.returncode == 0 else second).stderr)
        self.assertEqual(json.loads(self.output.read_bytes())['total_minutes'],
                         70 if first.returncode == 0 else 30)


class StagedFilePlatformTests(unittest.TestCase):
    def test_windows_uses_rename(self):
        with patch('session_report.os.name', 'nt'), patch('session_report.os.rename') as rename, \
                patch('session_report.os.link') as link:
            publish_staged('staged', 'output')
        rename.assert_called_once_with('staged', 'output')
        link.assert_not_called()

    def test_posix_uses_link_without_replacing(self):
        with patch('session_report.os.name', 'posix'), patch('session_report.os.rename') as rename, \
                patch('session_report.os.link') as link:
            publish_staged('staged', 'output')
        link.assert_called_once_with('staged', 'output')
        rename.assert_not_called()

    def test_windows_propagates_denial_without_fallback(self):
        with patch('session_report.os.name', 'nt'), \
                patch('session_report.os.rename', side_effect=PermissionError('denied')), \
                patch('session_report.os.link') as link:
            with self.assertRaises(PermissionError):
                publish_staged('staged', 'output')
        link.assert_not_called()
