# Python automation lab

Use Python 3.11 or newer and a trusted local practice folder. On Windows the tool renames the finished file to a free filename. On macOS and Linux it uses a filesystem that supports hard links, such as a typical APFS or ext4 volume. Keep the files together in one folder and open a terminal there. All records are fictional and the scripts use Python’s standard library.

## Preview and run the report

```text
python session_report.py --help
python session_report.py sessions.csv sample-report.json --dry-run
python session_report.py sessions.csv sample-report.json
python session_report.py sessions.csv sample-report.json
```

The dry run prints the JSON and leaves the destination absent if it did not exist before the run. The two normal runs print `created` and `unchanged` in the diagnostics. In the sample there are four sessions and 70 minutes. Library has 25 minutes and Studio has 45.

The alternate file has two sessions, 45 minutes, and totals of 15 for Studio and 30 for Workshop. Run it with a different output filename.

## Run the checks

```text
python -m unittest -v test_validation.py test_reporter.py
```

Four input-rule checks, five command-level checks and three tests for the platform-specific write should pass. The command-level checks run using their own temporary fixtures. If your system uses `python3` or `py -3`, use that command consistently instead of `python`.

## Contract

- Input is local UTF-8 CSV with the header `group,minutes`. Each row has a printable group label and a duration between zero and 1,440 whole minutes.
- Output is UTF-8 JSON with `session_count`, `total_minutes` and `minutes_by_group`.
- A successful command exits with status zero. A contract error or conflicting output exits with status two. Choose a fresh filename for a changed report.
- Use only a practice folder you control. If a staged write is denied, check that the folder is writable. On macOS or Linux, also check that the volume supports hard links.
