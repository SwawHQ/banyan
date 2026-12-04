import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {site,output,write,checked,cli} from '../../_tests/output-fixture.mjs';

test('image checks split responsive, share and icon failures and read resolved Hugo config',() => {
  const html = fs.readFileSync(path.join(site,'public/index.html'),'utf8');
  const image = '/media/content/photo.' + 'a'.repeat(64) + '.jpg';
  const candidate = '/media/content/photo.' + 'b'.repeat(64) + '.webp';
  const markup = '<a class=md-image-link target=_blank rel=noopener><picture class=md-responsive-image><source type=image/webp srcset="' + candidate + ' 600w" sizes="auto, 600px"><img src="' + image + '" width=900 height=600 sizes=auto loading=lazy decoding=async></picture></a>';
  const directory = output('responsive',html.replace('</body>',markup + '</body>'));
  write(directory,image.slice(1),'original'); write(directory,candidate.slice(1),'candidate');
  assert.equal(cli('check/img/responsive',[directory]).status,0);
  assert.equal(fs.existsSync(path.join(site,'node_modules')),false);
  write(directory,'index.html',html.replace('</body>',markup.replace(' sizes=auto','') + '</body>'));
  checked('check/img/responsive',directory,/img sizes must be auto/);
  write(directory,'index.html',html.replace('</body>',markup.replace('auto, 600px','wrong') + '</body>'));
  checked('check/img/responsive',directory,/webp sizes must start with auto/);
  write(directory,'index.html',html.replace('</body>',markup.replace('auto, 600px','auto')+'</body>'));
  assert.equal(cli('check/img/responsive',[directory]).status,0);
  assert.equal(cli('check/img/share',[directory]).status,0);
  const icons = output('icons',html.replace('</body>','<img class=icon--image src=/missing.png></body>'));
  checked('check/img/icons',icons,/existing hashed resource/);
  assert.equal(cli('check/img/responsive',[icons]).status,0);
  const shares = output('shares',html.replace('</head>','<meta property=og:image content="' + image + '"></head>'));
  write(shares,image.slice(1),'invalid JPEG');
  checked('check/img/share',shares,/not a readable JPEG/);
  const config=fs.readFileSync(path.join(site,'hugo.toml'),'utf8');
  try {
    write(directory,'index.html',html.replace('</body>',markup+'</body>'));
    for(const widths of ['[]','[0]','[-1]','[600.5]','"600"']) {
      write(site,'hugo.toml',config.replace('widths = [600]','widths = '+widths));
      checked('check/img/responsive',directory,/must define positive integer widths/);
    }
    write(site,'hugo.toml',config+'\n[languages.en]\nlocale = "en-US"\n[languages.fr]\nlocale = "fr-FR"\n[languages.fr.params.media.responsive_images]\nwidths = [420]\n');
    const localized=output('responsive-locale',html.replace('lang=en','lang=fr-FR').replace('</body>',markup.replace('600w','420w').replace('auto, 600px','auto, 420px')+'</body>'));
    write(localized,image.slice(1),'original');write(localized,candidate.slice(1),'candidate');
    assert.equal(cli('check/img/responsive',[localized]).status,0);
    write(localized,'index.html',fs.readFileSync(path.join(localized,'index.html'),'utf8').replace('lang=fr-FR','lang=en-US'));
    checked('check/img/responsive',localized,/expected 600w/);
  } finally {write(site,'hugo.toml',config);}
});
