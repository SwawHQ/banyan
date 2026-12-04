import {crc32,deflateRawSync} from 'node:zlib';

// Each local header is followed by compressed bytes. The directory records their offsets.
export function zip(entries) {
  const locals = [], directory = [];
  let offset = 0;
  if (entries.length >= 0xffff) throw new Error('Too many files for ZIP32.');
  for (const {name,bytes=Buffer.alloc(0),mode=0,flags=0x800,size=bytes.length} of entries) {
    const filename = Buffer.from(name), data = deflateRawSync(bytes), crc = crc32(bytes);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(flags,6);
    local.writeUInt16LE(8,8);
    local.writeUInt16LE(0x21,12); // 1980-01-01
    local.writeUInt32LE(crc,14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(size,22);
    local.writeUInt16LE(filename.length,26);

    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(0x314,4); // Unix file attributes
    local.copy(central,6,4,30);
    central.writeUInt32LE((mode << 16) >>> 0,38);
    central.writeUInt32LE(offset,42);
    locals.push(local,filename,data);
    directory.push(central,filename);
    offset += local.length+filename.length+data.length;
  }
  const end = Buffer.alloc(22), central = Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length,8);
  end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(central.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,central,end]);
}
