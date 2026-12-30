"""BF-BUILD. Measure entry to real Blood functions in a separate symbolized Wasm build.

Only the temporary kit is instrumented. Append a mutable i32 per named function
and set it on entry, after the local declarations. Existing indices never shift.
Fail if the compiler changes the ABI, loses a source function or adds imports.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
from io import BytesIO
import re
import zipfile


def number(stream):
    value = 0
    for shift in range(0, 35, 7):
        byte = stream.read(1)[0]
        value |= (byte & 127) << shift
        if byte < 128:
            return value
    raise ValueError('Unexpected Wasm integer')


def leb(n):
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)]) + leb(n >> 7)


def packed(data):
    return leb(len(data)) + data


def chunks(stream):
    while tag := stream.read(1):
        yield tag[0], stream.read(number(stream))


def names(raw):
    data = BytesIO(raw)
    if data.read(number(data)) != b'name':
        return {}
    funcs = BytesIO(dict(chunks(data))[1])
    found = {}
    for _ in range(number(funcs)):
        index = number(funcs)
        name = funcs.read(number(funcs)).decode()
        match = re.fullmatch(r'blood\$fieldwork_fieldwork\.(\w+)\$[0-9a-f]+', name)
        if match:
            # Generic instantiations can have a specialization suffix.
            found[index] = re.sub(r'_[0-9a-f]{32,33}$', '', match[1])
    return found


def instrument(wasm):
    stream = BytesIO(wasm)
    header = stream.read(8)
    if header != b'\0asm\1\0\0\0':
        raise ValueError('Unexpected Wasm header')
    sections = list(chunks(stream))
    if any(tag == 2 for tag, _ in sections):
        raise ValueError('The engine must be self-contained')
    symbols = {}
    for tag, data in sections:
        if tag == 0:
            symbols.update(names(data))
    required = set()
    for source in Path('engine').glob('*.blood'):
        required.update(re.findall(r'^\s*(?:priv |pub )?fn (\w+)', source.read_text(), re.M))
    if not required or set(symbols.values()) != required:
        raise ValueError(f'Blood function inventory mismatch {required ^ set(symbols.values())}')
    module = bytearray(header)
    for tag, data in sections:
        if tag in (6, 7, 10):
            body = BytesIO(data)
            count = number(body)
            if tag == 6:
                first = count
                data = leb(count + len(symbols)) + body.read() + b'\x7f\x01\x41\x00\x0b' * len(symbols)
                slot = {index: first + offset for offset, index in enumerate(symbols)}
            elif tag == 7:
                data = leb(count + len(symbols)) + body.read()
                for i, name in symbols.items():
                    data += packed(f'hit_{i}_{name}'.encode()) + b'\x03' + leb(slot[i])
            else:
                data = bytearray(leb(count))
                for index in range(count):
                    code = body.read(number(body))
                    if index in symbols:
                        locals_ = BytesIO(code)
                        for _ in range(number(locals_)):
                            number(locals_)
                            locals_.read(1)
                        start = locals_.tell()
                        code = code[:start] + b'\x41\x01\x24' + leb(slot[index]) + code[start:]
                    data.extend(packed(code))
        module.extend(bytes([tag]) + packed(data))
    return module, required


def main():
    with TemporaryDirectory() as temporary:
        temp = Path(temporary)
        output = temp / 'debug.wasm'
        run(['blood', 'build', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib',
             '--symbols', '--opt', '0', '-o', output], cwd='engine', check=True)
        program, required = instrument(output.read_bytes())
        with zipfile.ZipFile('public/fieldwork-kit.zip') as kit:
            kit.extractall(temp)
        root = temp / 'fieldwork-kit'
        (root / 'public/fieldwork.wasm').write_bytes(program)
        bridge = root / 'domain/blood.js'
        hook = """import {appendFileSync} from 'node:fs';
const observed = new Set();
process.on('exit',()=>{
  const hits=new Set();
  for(const instance of observed) for(const [key,flag] of Object.entries(instance)){
    if(key.startsWith('hit_') && flag.value)hits.add(key.replace(/^hit_\\d+_/, ''));
  }
  appendFileSync(process.env.BF_HITS,Array.from(hits).join('\\n')+'\\n');
});
"""
        bridge.write_text(hook + bridge.read_text().replace('current=exports;', 'if(exports)observed.add(exports);current=exports;'))
        tests = sorted(root.glob('*.test.mjs'))
        hits = temp / 'hits'
        import os
        run(['node', '--test', 'regression.mjs', *tests], cwd=root, check=True,
            env={**os.environ, 'BF_HITS': str(hits)})
        covered = set(hits.read_text().splitlines()) & required
        print(f'Blood function coverage {len(covered)}/{len(required)}')
        if covered != required:
            raise SystemExit('Unexercised Blood functions: ' + ', '.join(sorted(required - covered)))


if __name__ == '__main__':
    main()
