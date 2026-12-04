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

if __name__ == '__main__':
    print(parse_session([' Studio ', '25'], 2))
