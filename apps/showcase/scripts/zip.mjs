// A small ZIP reader and writer on Node's zlib, with no dependencies: enough for ChatGPT's plugin
// ZIPs. Reads stored and deflated entries; writes deflated ones with fixed timestamps, so the same
// files always make the same bytes.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const localSignature = 0x04034b50;
const centralSignature = 0x02014b50;
const endSignature = 0x06054b50;
/** General-purpose flag bit 11: the names are UTF-8. */
const utf8Names = 0x0800;
/** 1980-01-01 00:00, the earliest DOS date. */
const dosTime = 0;
const dosDate = (0 << 9) | (1 << 5) | 1;

/**
 * The end-of-central-directory record: it sits in the last 64 KiB plus its own 22 bytes.
 * @param {Buffer} zip
 */
function findEnd(zip) {
	const lowest = Math.max(0, zip.length - 0xffff - 22);
	for (let offset = zip.length - 22; offset >= lowest; offset -= 1)
		if (zip.readUInt32LE(offset) === endSignature) return offset;
	throw new Error('not a ZIP file (no end of central directory)');
}

/**
 * Reads a ZIP into its files, by name (folders left out).
 * @param {Buffer} zip
 * @returns {Map<string, Buffer>}
 */
export function readZip(zip) {
	const end = findEnd(zip);
	const count = zip.readUInt16LE(end + 10);
	let offset = zip.readUInt32LE(end + 16);
	const files = new Map();
	for (let index = 0; index < count; index += 1) {
		if (zip.readUInt32LE(offset) !== centralSignature)
			throw new Error('a broken ZIP (bad central directory entry)');
		const method = zip.readUInt16LE(offset + 10);
		const size = zip.readUInt32LE(offset + 20);
		const nameLength = zip.readUInt16LE(offset + 28);
		const extraLength = zip.readUInt16LE(offset + 30);
		const commentLength = zip.readUInt16LE(offset + 32);
		const local = zip.readUInt32LE(offset + 42);
		const name = zip.toString('utf8', offset + 46, offset + 46 + nameLength);
		offset += 46 + nameLength + extraLength + commentLength;
		if (name.endsWith('/')) continue;
		if (zip.readUInt32LE(local) !== localSignature)
			throw new Error(`a broken ZIP (bad local header for ${name})`);
		const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
		const data = zip.subarray(start, start + size);
		if (method === 0) files.set(name, Buffer.from(data));
		else if (method === 8) files.set(name, inflateRawSync(data));
		else throw new Error(`${name} uses ZIP method ${method}; only stored and deflate are read`);
	}
	return files;
}

/**
 * Writes files into a ZIP, deflated, in the order given.
 * @param {Map<string, Buffer | Uint8Array | string> | Iterable<[string, Buffer | Uint8Array | string]>} entries
 * @returns {Buffer}
 */
export function writeZip(entries) {
	const locals = [];
	const centrals = [];
	let offset = 0;
	for (const [name, contents] of entries) {
		const data = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
		const packed = deflateRawSync(data, { level: 9 });
		const nameBytes = Buffer.from(name, 'utf8');
		const crc = crc32(data);

		const local = Buffer.alloc(30);
		local.writeUInt32LE(localSignature, 0);
		local.writeUInt16LE(20, 4);
		local.writeUInt16LE(utf8Names, 6);
		local.writeUInt16LE(8, 8);
		local.writeUInt16LE(dosTime, 10);
		local.writeUInt16LE(dosDate, 12);
		local.writeUInt32LE(crc, 14);
		local.writeUInt32LE(packed.length, 18);
		local.writeUInt32LE(data.length, 22);
		local.writeUInt16LE(nameBytes.length, 26);
		local.writeUInt16LE(0, 28);

		const central = Buffer.alloc(46);
		central.writeUInt32LE(centralSignature, 0);
		central.writeUInt16LE(20, 4);
		central.writeUInt16LE(20, 6);
		central.writeUInt16LE(utf8Names, 8);
		central.writeUInt16LE(8, 10);
		central.writeUInt16LE(dosTime, 12);
		central.writeUInt16LE(dosDate, 14);
		central.writeUInt32LE(crc, 16);
		central.writeUInt32LE(packed.length, 20);
		central.writeUInt32LE(data.length, 24);
		central.writeUInt16LE(nameBytes.length, 28);
		central.writeUInt32LE(offset, 42);

		locals.push(local, nameBytes, packed);
		centrals.push(central, nameBytes);
		offset += local.length + nameBytes.length + packed.length;
	}
	const directory = Buffer.concat(centrals);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(endSignature, 0);
	const count = centrals.length / 2;
	end.writeUInt16LE(count, 8);
	end.writeUInt16LE(count, 10);
	end.writeUInt32LE(directory.length, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...locals, directory, end]);
}
