export function prepareStarter(files,edition,development) {
  function write(name,text) {
    files.set(name,{name,bytes:Buffer.from(text.trimEnd()+'\n'),mode:0o100644});
  }
  function read(name) {
    if (!files.has(name)) throw new Error('Missing starter file: '+name);
    return files.get(name).bytes.toString('utf8');
  }
  write('hugo.toml',read('hugo.toml')
    .replace(/^baseURL\s*=.*$/m,'baseURL = "https://example.org/"')
    .replace(/^content_source\.[^\n]*\n?/gm,''));
  write('go.mod',read('go.mod').replace(/^module\s+\S+/m,'module example.org/my-site'));

  const pages = [
    ['', 'First article', 'This is the first entry in my notebook.', 'Welcome to my notebook.'],
    ['.zh', '第一篇文章', '这是我的第一篇手记。', '欢迎阅读我的手记。'],
    ['.ar', 'المقال الأول', 'هذه أول مقالة في دفتري.', 'مرحبًا بكم في دفتري.']
  ];
  for (const [suffix,title,body,welcome] of pages) {
    const home = 'content/home/index'+suffix+'.md';
    const header = read(home).match(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/);
    if (!header) throw new Error('Missing front matter in '+home);
    write(home,header[0].replace(/^description:.*$/m,'description: '+welcome)+'\n\n'+welcome);
    write('content/first-article/index'+suffix+'.md',[
      '---','title: '+title,'description: '+body,'date: 2026-01-01','url: p/first-article/','---','',body
    ].join('\n'));
  }
  write('README.md',[
    '# Banyan starter · '+edition,'',
    'Run these commands from the site root. On Linux or macOS use `sh ./swban`.','',
    '```powershell','.\\swban.cmd base/packages/ensure',
    '.\\swban.cmd '+(development?'dev':'server'),
    '.\\swban.cmd '+(development?'dev/build':'build'),'```','',
    'Set the public URL in hugo.toml and the module name in go.mod.',
    'Edit content/home/ for the welcome page and content/first-article/ for the sample article.'
  ].join('\n'));
}
