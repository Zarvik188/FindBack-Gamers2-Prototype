import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req=createRequire(path.join(process.env.CODEX_NODE_MODULES,'_entry.cjs'));
const {Presentation,PresentationFile}=await import(pathToFileURL(req.resolve('@oai/artifact-tool')));
const skill=process.env.PRESENTATIONS_SKILL;
const {defineLayoutSlot,fillLayoutSlot,addSlideNumber}=await import(pathToFileURL(path.join(skill,'container_tools/native_layout_slots.mjs')));
const {makeSpeakerNotesParagraphs,applyPresentationChartFont,finalizePresentation}=await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')));
const root=path.resolve('.'),base=path.join(root,'beta'),out=path.join(base,'deliverables'),build=path.join(base,'.build');
await fs.mkdir(out,{recursive:true});await fs.mkdir(build,{recursive:true});
const deck=Presentation.create({slideSize:{width:1280,height:720}});
const C={ink:'#143b34',green:'#276858',cream:'#f5f6f1',sub:'#526962',gold:'#bd9451',white:'#ffffff'};
deck.theme.defaultFont='Microsoft YaHei';
const F='Microsoft YaHei',fontPolicy={basis:'design',families:[F]};
function text(slide,name,value,x,y,w,h,size=22,color=C.ink,bold=false){const q=slide.shapes.add({name,geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{style:'solid',fill:'none',width:0}});q.text=value;q.text.style={typeface:F,fontSize:`${size}pt`,color,bold,verticalAlignment:'top',wrap:true};return q}
const master=deck.masters.add('Body master');
const layout=deck.layouts.add('Beta body');layout.setParentLayoutId(master.id);
const titleSlot=defineLayoutSlot(layout,{name:'Title',type:'title',index:0,position:{left:60,top:50,width:1160,height:80},style:{typeface:F,fontSize:'32pt',bold:true,color:C.ink,verticalAlignment:'top'}});
const subtitleSlot=defineLayoutSlot(layout,{name:'Subtitle',type:'subtitle',index:1,position:{left:62,top:140,width:1150,height:62},style:{typeface:F,fontSize:'18pt',color:C.sub}});
text(master,'Footer','拾光 FindBack  β阶段版  2026-12-05',62,677,900,25,10,C.sub);
addSlideNumber(master,{position:{left:1170,top:677,width:50,height:25},style:{typeface:F,fontSize:'10pt',color:C.sub,alignment:'right'}});
function page(title,subtitle=''){const s=deck.slides.add({layoutId:layout.id});s.background.fill=C.cream;fillLayoutSlot(s,titleSlot,title);if(subtitle)fillLayoutSlot(s,subtitleSlot,subtitle);return s}
function notes(s,cue,sources){s.speakerNotes.text=makeSpeakerNotesParagraphs({cues:[cue],sources:sources||['FindBack β 本地源码与2026-12-05测试记录']})}
function image(s,file,x,y,w,h,fit='contain'){const bytes=readFileSync(path.join(root,file));s.images.add({blob:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),contentType:file.endsWith('.jpg')?'image/jpeg':'image/png',alt:path.basename(file),fit,position:{left:x,top:y,width:w,height:h}})}
{
 const s=deck.slides.add();s.background.fill=C.ink;
 image(s,'frontend/images/bag.jpg',720,0,560,720,'cover');
 text(s,'Title','拾光 FindBack\nβ 冲刺阶段汇报',58,100,620,180,42,C.white,true);
 text(s,'Subtitle','AI 识别物品类型与标签\n自动查找相近记录和发布者',62,350,590,130,24,'#dcebe3');
 text(s,'Audience','Gamers2  2026年12月5日阶段版',62,624,590,40,15,'#dcebe3');
 notes(s,'接下来主要演示上传照片之后如何找到相近拾物记录，以及原有认领流程如何继续使用。',['项目委托人12/5需求；frontend/images/bag.jpg为既有课程生成式示例配图']);
}
{
 const s=page('β 版本把图片识别接到找物品的下一步','接续 α 的人工核验和双方交接流程');
 const items=[['上传照片','模型推荐分类和标签，用户可修改'],['查看候选','显示物品图、发布者、地点、日期和匹配原因'],['进入认领','查看详情并提交没有公开的特征'],['人工交接','拾主核验，双方分别确认后完成归还']];
 items.forEach(([a,b],i)=>{const y=235+i*94;text(s,'Step '+i,String(i+1).padStart(2,'0'),64,y,80,60,27,C.gold,true);text(s,'Panel heading '+i,a,158,y,250,55,24,C.ink,true);text(s,'Description '+i,b,435,y,770,70,21,C.sub)});
 notes(s,'现场先上传背包照片，检查系统填入的标签，再从候选记录进入详情。推荐分只负责排序，不能跳过拾主核验。');
}
{
 const s=page('上传图片后自动填写分类与标签','用户仍可修改推荐结果，模型不可用时可手动发布');
 image(s,'beta/evidence/2026-12-05/ai-crop.png',60,220,650,410);
 text(s,'Panel heading','本地模型识别',760,240,430,55,24,C.ink,true);
 text(s,'Body','图片在本机处理\n\n识别背包并推荐“生活用品”\n\n标签随物品记录保存',760,316,440,260,21,C.sub);
 notes(s,'选择背包照片，等待分类和标签自动填入，然后把标签改为“背包、绿色”，证明人工修订仍可保存。',['Edge实际截图：beta/evidence/2026-12-05/edge-01-ai-matches.png','模型：https://huggingface.co/Xenova/clip-vit-base-patch32']);
}
{
 const s=page('候选记录同时给出拾主公开信息','推荐只包含已审核、寻找中的反向记录');
 image(s,'beta/evidence/2026-12-05/matched-crop.png',60,220,1155,380);
 text(s,'Caption','按标签、分类、地点与日期排序，点击详情后继续认领',65,614,1140,40,19,C.sub);
 notes(s,'指出一条候选的发布者昵称、地点、日期与推荐原因。打开详情后能申请认领。匹配不会展示邮箱、私密参考答案或他人的申请证据。',['Edge实际截图：edge-02-published-matches.png；backend/service.mjs candidateMatches']);
}
{
 const s=page('误申请可以撤回，处理历史仍保留','仅申请者可撤回待处理申请，已通过的交接不能撤回');
 image(s,'beta/evidence/2026-12-05/withdraw-crop.png',60,220,800,400);
 text(s,'Body','撤回后通知拾主\n\n需要时可以重新申请\n\n原有双向确认继续生效',900,280,310,280,21,C.sub);
 notes(s,'提交一个申请，展示撤回按钮和确认弹窗，再确认撤回。状态变成已撤回，页面重新提供申请入口。',['tests/beta.test.mjs B01；Edge实际截图：edge-03-withdraw.png']);
}
{
 const s=page('折叠伞示例需要人工确认','固定6张课程配图仅用于集成检查，尚无真实照片准确率结论');
 image(s,'frontend/images/umbrella.jpg',64,235,550,330,'contain');
 text(s,'Panel heading','这次实际看到的边界',675,235,530,60,24,C.ink,true);
 text(s,'Body','5张自动分类正确\n背包、耳机、钥匙、书本、水杯\n\n1张折叠伞结果不确定\n不强行填写，交给用户确认',675,315,530,260,21,C.sub);
 text(s,'Caption','模型分值是预设候选间的相对相似度，不能当作正确概率',65,618,1150,40,17,C.sub);
 notes(s,'这张折叠伞没有得到可靠分类。演示不确定提示和手动选择，说明失败处理也是本轮验收内容。',['ai/smoke.py；beta/evidence/2026-12-05/image-recognition.json']);
}
{
 const s=page('43项自动回归通过，两种浏览器完成主流程','同时检查手动修订、候选拾主、保存、撤回与390px布局');
 text(s,'Panel heading left','接口与数据',65,230,520,60,26,C.ink,true);
 text(s,'Metric','43 / 43',65,305,540,110,48,C.green,true);
 text(s,'Body left','含权限、输入校验、标签保存\n匹配范围、状态与旧流程回归',65,444,540,130,21,C.sub);
 text(s,'Panel heading right','页面与操作',680,230,520,60,26,C.ink,true);
 text(s,'Body right','Edge  7项场景通过\n\nFirefox  7项场景通过\n\n390px无水平溢出，0条页面异常',680,325,530,235,22,C.sub);
 notes(s,'自动用例总数由原有30项与本轮13项组成，不是代码覆盖率。浏览器各7项是同一场景清单的一次执行。',['beta/evidence/2026-12-05/all-tests.tap；browser-report.json']);
}
{
 const s=page('12月5日完成25 SP，剩余11 SP','总范围36 SP，SP表示任务估算，未计入未完成活动');
 const chart=s.charts.add('bar',{position:{left:65,top:240,width:690,height:345},categories:['12月5日'],series:[{name:'总范围（SP）',values:[36],fill:C.gold},{name:'已完成（SP）',values:[25],fill:C.green}],barOptions:{direction:'column',grouping:'clustered'},hasLegend:true,legend:{position:'bottom',textStyle:{typeface:F,fontSize:'16pt'}},xAxis:{textStyle:{typeface:F,fontSize:'16pt'}},yAxis:{min:0,max:40,textStyle:{typeface:F,fontSize:'15pt'},majorGridlines:{style:'solid',fill:'#dde5de',width:1}},dataLabels:{showValue:true,position:'outEnd',textStyle:{typeface:F,fontSize:'17pt'}}});
 applyPresentationChartFont(chart,{fontFamily:F});
 text(s,'Panel heading','剩余工作',815,250,360,65,24,C.ink,true);
 text(s,'Body','真实用户试用调查\n\n五个日期的完整日志发表\n\n成员复盘和最终答辩',815,335,380,260,21,C.sub);
 text(s,'Caption','只有当前一个实际检查点，后续进度按真实结果追加',65,620,1140,40,17,C.sub);
 notes(s,'本轮将AI识别和匹配显式列入范围。尚待团队真实活动与发表的部分没有计为完成。不要把当前检查点画成已经完成整段冲刺。',['beta/tasks.json；evidence/2026-12-05/burnup.csv']);
}
{
 const s=page('本地可运行版本用于本轮课堂演示','Node.js 24、SQLite和Python本地模型');
 text(s,'Panel heading left','启动',65,240,520,60,26,C.ink,true);
 text(s,'Body left','在项目根目录执行 npm start\n\n打开 http://127.0.0.1:5180\n\n其他电脑先按AI说明安装依赖和模型',65,335,530,230,21,C.sub);
 text(s,'Panel heading right','现场演示顺序',690,240,520,60,26,C.ink,true);
 text(s,'Body right','上传图片并修改标签\n\n查看候选拾主，提交或撤回申请\n\n切换拾主核验，再双方确认交接',690,335,530,230,21,C.sub);
 notes(s,'当前电脑已具备模型和依赖。课堂将主要时间留给实际操作。旧托管站尚未升级为AI版，不能用旧链接替代本地新版本。',['ai/README.md；backend/server.mjs']);
}
{
 const s=page('后续按五个不同日期记录与发表','最终截止2026年12月13日23:59');
 text(s,'Panel heading left','教师要求',65,240,520,60,26,C.ink,true);
 text(s,'Body left','5篇日志在5个不同日期发布\n\n每篇有Scrum、PM报告和燃起图\n\n每次使用真实且不重复的站会照片',65,332,540,250,21,C.sub);
 text(s,'Panel heading right','当前待补',690,240,520,60,26,C.ink,true);
 text(s,'Body right','全体成员实际工时、成果和收获\n\n用户试用回收与问题处理结果\n\n正式博客链接和课程提交回执',690,332,540,250,21,C.sub);
 notes(s,'建议的五日排期为12/5、7、9、11、12。教师没有要求固定两天一次。两篇前置文章已经错过冲刺前时点，应如实补交。此稿是12/5阶段版，最终答辩前更新真实进展。',['教师原帖：https://bbs.csdn.net/topics/620628430；beta/要求与提交核对.md']);
}
for(const [i,s] of deck.slides.items.entries()){
 const blob=await deck.export({slide:s,format:'png',scale:1});await fs.writeFile(path.join(build,`slide-${String(i+1).padStart(2,'0')}.png`),new Uint8Array(await blob.arrayBuffer()));
}
const candidate=path.join(build,'beta-candidate.pptx');await (await PresentationFile.exportPptx(deck)).save(candidate);
const workbookNote=spawnSync(process.env.CODEX_PYTHON,[path.join(base,'scripts/chart-source-note.py'),candidate],{encoding:'utf8',windowsHide:true});if(workbookNote.status!==0)throw Error(workbookNote.stderr);
const result=await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath:path.join(out,'拾光FindBack-β冲刺答辩-12月5日阶段版.pptx'),pythonExecutable:process.env.CODEX_PYTHON,integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry'],requestedSlideCount:9,fontPolicy,requiredNativeChartOwnerSlides:[8],verifyArtifactToolImport:true,receiptPath:path.join(build,'validation.json')});
console.log(JSON.stringify(result));
