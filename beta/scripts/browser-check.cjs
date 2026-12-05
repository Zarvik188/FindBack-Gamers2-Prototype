const { createRequire } = require('node:module');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const runtime = process.env.CODEX_NODE_MODULES;
if (!runtime) throw Error('Set CODEX_NODE_MODULES to bundled Node packages');
const { chromium, firefox } = createRequire(path.join(runtime, '_entry.cjs'))('playwright');
const root = path.resolve(__dirname,'../..'), out=path.join(root,'beta/evidence/2026-12-05');
async function run(engine) {
  const browser = engine==='firefox'
    ? await firefox.launch({executablePath:path.join(root,'.tools/browsers/firefox-1538/firefox/firefox.exe'),headless:true})
    : await chromium.launch({channel:'msedge',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:1000}}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const base='http://127.0.0.1:5186';
  const setup = await browser.newContext();
  const api=setup.request;
  async function post(endpoint,body){const r=await api.post(base+'/api'+endpoint,{data:body}); assert.ok(r.ok(),await r.text());return r.json()}
  const suffix=engine+'-'+require('node:crypto').randomUUID().slice(0,8).replace(/[0-9]/g,'a');
  let found;
  try {
    await post('/demo',{persona:'owner'});
    found=await post('/items',{type:'found',title:'图书馆拾到绿色背包 '+suffix,category:'生活用品',place:'图书馆',happened_on:'2026-12-01',description:'图书馆靠窗位置拾到一个背包，等待失主核验。',question:'包里有什么特殊物品？',private_note:'一本黄色数学笔记',tags:['背包']});
    await post('/demo',{persona:'admin'}); await post('/admin/items/'+found.id,{decision:'approved',note:'教学测试记录，公开内容已检查'});
    await page.goto(base); await page.getByRole('heading',{name:'校园失物招领',exact:true}).waitFor();
    await page.getByRole('button',{name:'登录 / 演示身份'}).click();
    await page.locator('[data-action=demo][data-persona=claimant]').click();
    await page.getByRole('link',{name:'发布寻物',exact:true}).click();
    await page.locator('#photo-input').setInputFiles(path.join(root,'frontend/images/bag.jpg'));
    await page.waitForFunction(()=>document.querySelector('[name=tags]')?.value==='背包',{},{timeout:65000});
    assert.equal(await page.locator('[name=category]').inputValue(),'生活用品');
    await page.locator('#match-preview').getByText('发布者：拾主').first().waitFor();
    assert.ok((await page.locator('#match-preview').innerText()).includes('图书馆拾到绿色背包'));
    await page.locator('#toast').evaluate(el=>el.className='');
    await page.screenshot({path:path.join(out,engine+'-01-ai-matches.png'),fullPage:true});
    await page.locator('[name=tags]').fill('背包，绿色');
    await page.locator('[name=title]').fill('寻找绿色双肩包 '+suffix);
    await page.locator('[name=place]').selectOption('图书馆');
    await page.locator('textarea[name=description]').fill('在图书馆遗失一个绿色双肩包，请帮忙寻找。');
    await page.getByRole('button',{name:'提交审核',exact:true}).click();
    await page.getByRole('heading',{name:'寻找绿色双肩包 '+suffix,exact:true}).waitFor();
    await page.getByRole('heading',{name:'可能对应的拾物与拾主'}).waitFor();
    const lost=page.url().split('/item/')[1];
    const item=await page.request.get(base+'/api/items/'+lost); assert.deepEqual((await item.json()).item.tags,['背包','绿色']);
    await page.locator('#toast').evaluate(el=>el.className='');
    await page.screenshot({path:path.join(out,engine+'-02-published-matches.png'),fullPage:true});
    await page.goto(base+'/#/item/'+found.id);
    await page.getByRole('button',{name:'申请认领',exact:true}).click();
    await page.locator('[name=evidence]').fill('包内有一本黄色数学笔记');
    await page.getByRole('button',{name:'提交申请',exact:true}).click();
    await page.getByRole('button',{name:'撤回申请',exact:true}).waitFor();
    await page.screenshot({path:path.join(out,engine+'-03-withdraw.png'),fullPage:true});
    await page.getByRole('button',{name:'撤回申请',exact:true}).click();
    await page.getByRole('button',{name:'确认撤回',exact:true}).click();
    await page.getByText('已撤回',{exact:true}).waitFor();
    await page.getByRole('button',{name:'申请认领',exact:true}).waitFor();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/#/publish/lost'); await page.locator('#publish-form').waitFor();
    await page.locator('[name=tags]').fill('背包'); await page.locator('[name=category]').selectOption('生活用品');
    await page.getByRole('button',{name:'匹配相关失物 / 拾物'}).click();
    await page.locator('#match-preview .claim').first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile horizontal overflow');
    await page.screenshot({path:path.join(out,engine+'-04-mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    return {engine,status:'passed',scenarios:['图片识别与自动填充','拾主信息与候选推荐','手动标签修改和持久化','发布后匹配','认领撤回与再次申请入口','390px布局','无页面脚本错误']};
  } finally {await setup.close();await browser.close()}
}
(async()=>{const results=[];for(const engine of ['edge','firefox']){const r=await run(engine);results.push(r);console.log(JSON.stringify(r))}await fs.writeFile(path.join(out,'browser-report.json'),JSON.stringify(results,null,2))})().catch(e=>{console.error(e);process.exitCode=1});


