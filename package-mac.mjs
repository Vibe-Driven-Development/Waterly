import { packager } from '@electron/packager'
import { mkdtemp, readFile, writeFile, cp } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { basename } from 'node:path'

const pkg = JSON.parse(await readFile('package.json','utf8'))
const dir = await mkdtemp('build/app-'+pkg.version+'-')
await cp('dist',dir+'/dist',{recursive:true,filter:src=>!['dist/lagoon.png','dist/studio.png'].includes(src)})
await cp('build/electron',dir+'/build/electron',{recursive:true})
const {name,productName,main,version,description}=pkg
await writeFile(dir+'/package.json',JSON.stringify({name,productName,main,version,description}))
for(const dep of ['three','lucide']) {
  await cp('node_modules/'+dep+'/LICENSE',dir+'/'+dep.split('/').pop()+'-LICENSE.txt')
}
const paths=await packager({
  dir, name:productName, appBundleId:'local.waterly.desktop', electronVersion:pkg.devDependencies.electron,
  platform:'darwin',arch:process.arch, out:'release',icon:'build/Waterly.icns',overwrite:true,
  prune:false,asar:true,osxSign:false
})
for (const path of paths) {
  const bundle=path+'/Waterly.app'
  execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',bundle])
  const archive='release/'+productName+'-'+version+'-mac-'+process.arch+'.zip'
  execFileSync('/usr/bin/ditto',['-c','-k','--sequesterRsrc','--keepParent',bundle,archive])
  const digest=createHash('sha256')
  for await (const chunk of createReadStream(archive)) digest.update(chunk)
  await writeFile(archive+'.sha256',digest.digest('hex')+'  '+basename(archive)+'\n')
  console.log(bundle,archive)
}
