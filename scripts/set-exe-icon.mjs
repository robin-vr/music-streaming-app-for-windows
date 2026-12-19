// Sets the icon and version info of dist/win-unpacked/Sonora.exe without needing Wine.
import fs from 'node:fs';
import * as ResEdit from 'resedit';

const exePath = process.argv[2] || 'dist/win-unpacked/Sonora.exe';
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);

const ico = ResEdit.Data.IconFile.from(fs.readFileSync('build/icon.ico'));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 1;
const lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map(i => i.data));

const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
if (vi) {
  const [a, b, c] = pkg.version.split('.').map(Number);
  vi.setFileVersion(a, b, c, 0, 1033);
  vi.setProductVersion(a, b, c, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: 'Sonora music player', ProductName: 'Sonora', CompanyName: 'Sonora',
    OriginalFilename: 'Sonora.exe', InternalName: 'Sonora', LegalCopyright: '', FileVersion: pkg.version, ProductVersion: pkg.version,
  });
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('Updated icon and version info:', exePath);
