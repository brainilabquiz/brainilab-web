import argparse
import csv
import json
import logging
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

def parse_session(fields, line):
    if len(fields) != 2:
        raise ValueError(f'line {line}: expected two fields')
    group, raw = (field.strip() for field in fields)
    if not group or not group.isprintable():
        raise ValueError(f'line {line}: enter a printable group name')
    if not (1 <= len(raw) <= 4 and raw.isascii() and raw.isdecimal()):
        raise ValueError(f'line {line}: minutes must be 0 to 1440 in whole digits')
    minutes = int(raw)
    if minutes > 1440:
        raise ValueError(f'line {line}: minutes must be 0 to 1440')
    return group, minutes


def read_sessions(path):
    with path.open(encoding='utf-8-sig', newline='') as source:
        reader = csv.reader(source, strict=True)
        try:
            if next(reader, None) != ['group', 'minutes']:
                raise ValueError('expected CSV header group,minutes')
            for fields in reader:
                yield parse_session(fields, reader.line_num)
        except csv.Error as error:
            raise ValueError(f'line {reader.line_num}: invalid CSV quoting') from error


def summarise(sessions):
    total = 0
    count = 0
    groups = {}
    for group, minutes in sessions:
        groups[group] = groups.get(group, 0) + minutes
        total += minutes
        count += 1
    return {'session_count': count, 'total_minutes': total, 'minutes_by_group': groups}


def report_bytes(report):
    text = json.dumps(report, ensure_ascii=False, sort_keys=True, indent=2)
    return (text + '\n').encode('utf-8')


def destination_state(output, contents):
    if output.is_symlink():
        raise FileExistsError('destination is a symbolic link; choose a fresh path')
    try:
        existing = output.read_bytes()
    except FileNotFoundError:
        return 'available'
    if existing != contents:
        raise FileExistsError('a different report already exists; choose a fresh path')
    return 'unchanged'


def publish_staged(staged, output):
    # Windows rename refuses an existing destination. POSIX rename can replace it.
    if os.name == 'nt':
        os.rename(staged, output)
    else:
        os.link(staged, output)


def write_report(output, contents):
    if destination_state(output, contents) == 'unchanged':
        return 'unchanged'
    with TemporaryDirectory(prefix='.report-', dir=output.parent) as temp:
        staged = Path(temp) / 'report.json'
        staged.write_bytes(contents)
        try:
            publish_staged(staged, output)
        except FileExistsError:
            if destination_state(output, contents) == 'unchanged':
                return 'unchanged'
            raise FileExistsError('the destination changed during the write; try a fresh path')
    return 'created'


def main():
    parser = argparse.ArgumentParser(description='Summarise sessions from local CSV')
    parser.add_argument('input', type=Path, help='CSV with group and minutes fields')
    parser.add_argument('output', type=Path, help='destination JSON path')
    parser.add_argument('--dry-run', action='store_true', help='validate and preview only')
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(message)s')
    try:
        if args.input.resolve() == args.output.resolve():
            raise ValueError('choose different input and output paths')
        if not args.output.parent.is_dir():
            raise ValueError('the output folder must already exist')
        report = summarise(read_sessions(args.input))
        contents = report_bytes(report)
        if args.dry_run:
            state = destination_state(args.output, contents)
            outcome = 'would create' if state == 'available' else 'unchanged'
            sys.stdout.write(contents.decode('utf-8'))
        else:
            outcome = write_report(args.output, contents)
        logging.info('%s; rows=%s; minutes=%s',
                     outcome, report['session_count'], report['total_minutes'])
    except (OSError, ValueError) as error:
        logging.error('%s', error)
        return 2
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
