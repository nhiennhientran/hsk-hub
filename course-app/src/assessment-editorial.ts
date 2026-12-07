import type {Copy,Lesson,Question} from './types.ts';
import viPrompts from './vocab-student-prompts.json' with {type:'json'};
import {orderingStudentPrompt} from './ordering-student-prompt.ts';
const viById:Partial<Record<string,string>>=viPrompts;
// Match both id and source text before displaying classroom-specific context.
const clarified: Record<string,[string,string]> = {
 '2:01:01':['王老师______我来机场接你。','王老师留在学校上课，不能来机场，就打电话______我来接你。'],
 '2:01:05':['飞机______到了，我们去接朋友吧。','机场屏幕上写着“已到达”。飞机______到了，我们快去接朋友吧。'],
 '2:03:03':['吃饭前要洗______。','老师提醒大家，刚在操场玩过，吃饭前要用肥皂洗______。'],
 '2:03:04':['妈妈不帮我拿书，我______拿。','没人帮忙，这些书只好我______拿。'],
 '2:04:08':['姐姐的书包很好看，妹妹的______好看。','大家都说两个书包好看，不过妹妹的要比姐姐的漂亮一点儿。比较起来，妹妹的书包______好看。'],
 '3:02:02':['走了很久，我想喝水，因为我很______。','走了很久，我一点儿也不饿，腿也不累，就是嘴里很干。我很______，想喝水。'],
 '3:02:06':['想表达“Bạn muốn uống gì thì tôi gọi thứ đó”，哪句正确？','两个人一起点饮料：朋友挑喜欢喝的，由你替他点。你对朋友怎么说？'],
 '3:03:01':['朋友问你喜欢新房子吗。你想用口语表示“khá thích”，哪句最合适？','朋友问你喜欢新房子吗。你想用口语告诉他，你喜欢新房子，但还没到特别喜欢的程度。哪句最合适？'],
 '3:13:02':['我们家的新____住在隔壁。','昨天隔壁搬来一家人。他们和我们原来不认识，也不在一起工作。他们是我们的新____。'],
 '3:13:05':['这道菜的____很简单。','这道菜的____很简单：把鸡蛋打好，放进锅里炒两分钟就行。'],
 '3:13:08':['我们一边喝茶，一边____。','我和爷爷坐在桌边喝茶。他问我学校里的事，我也问起他的朋友。我们一边喝茶，一边____。'],
 '3:13:09':['这对____结婚二十年了。','照片上是我爸爸和妈妈。他们俩是结婚二十年的一对____。'],
 '3:14:04':['今天下午有三____汉语课。','今天下午只上汉语这一门课。从两点开始，每上四十分钟休息一次，一共上三____。'],
};
export function studentHomeworkPrompt(q: Question, preserveOldChinese=true): Copy {
 if(q.part==='ordering')return orderingStudentPrompt(q);
 const m=/^hsk([23])-fltrp-2026:l(\d{2}):hw(\d{2})$/.exec(q.id);
 if(q.part!=='vocabGrammar'||!m)return q.prompt;
 const change=clarified[`${m[1]}:${m[2]}:${m[3]}`];
 return {zh:!preserveOldChinese&&change&&q.prompt.zh===change[0]?change[1]:q.prompt.zh,vi:viById[q.id]??q.prompt.vi};
}
// Seeded permutation within short, separate balanced blocks: no predictable ABC cycle;
// option values stored in drafts, backups, and receipts are ORIGINAL indexes, never letters.
function shuffled<T>(values:T[],seed:string):T[] {
 let h=2166136261; for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);
 for(let i=values.length-1;i>0;i--){
   h^=h<<13;h^=h>>>17;h^=h<<5;const j=(h>>>0)%(i+1);
   [values[i],values[j]]=[values[j]!,values[i]!];
 }return values;
}
function optionPresentation(q:Question,m:RegExpExecArray):number[]|undefined {
 const n=q.options?.length;
 if(!n||!(q.part==='translationChoice'||q.part==='vocabGrammar')||typeof q.answer!=='number')return undefined;
 const per=q.part==='translationChoice'?5:10, pos=+m[3]-(q.part==='translationChoice'?21:1);
 if(pos<0||pos>=per||q.answer<0||q.answer>=n)throw Error('课程题号或选项编号有误：'+q.id);
 const ordinal=(m[1]==='3'?15*per:0)+(+m[2]-1)*per+pos;
 const indices=Array.from({length:n},(_,i)=>i);
 const target=shuffled([...indices],`assessment-v1:${q.part}:${Math.floor(ordinal/n)}`)[ordinal%n]!;
 const others=shuffled(indices.filter(i=>i!==q.answer),q.id+':others');
 others.splice(target,0,q.answer);return others;
}
// Each alternative below was read as a complete sentence in its displayed context.
// Anchor it to the exact ORIGINAL tile sequence; do not run generic word-swapping rules.
const orderingVariants:Record<string,[string,...string[]]>={
 '2:03:15':["他|每|天|都|很|累。", "120345"],
 '2:04:12':["因为|我|喜欢|绿色，|所以|我买了|这个书包。", "1023456"],
 '2:06:12':["老师|昨天|早早地|到了|我们的|教室。", "102345"],
 '2:06:14':["妈妈|让|我|在家|好好地|休息|两天。", "0124356"],
 '2:07:12':["妹妹|昨天晚上|睡|得|不|好。", "102345"],
 '2:07:13':["哥哥|足球|踢|得|不错。", "10234"],
 '2:08:12':["虽然|今天|下雨了，|但是|我|还是|去跑步了。", "1023456"],
 '2:09:13':["妹妹|昨天|看了|两个|小时|电视。", "102345"],
 '2:09:15':["弟弟|学中文|学了|三|年|了。", "102345"],
 '2:10:11':["这个字|我|写|错|了。", "10234"],
 '2:10:13':["哥哥|下个月|就要|去北京|了。", "10234"],
 '2:10:15':["这些词|的|意思|我|都|懂|了。", "3012456"],
 '2:11:12':["在我们班，|小美|说中文|说得|最好。", "10234"],
 '2:11:15':["你|现在|拿着|我的手机|没有？", "10234"],
 '2:12:12':["哥哥|睡得|比|我|晚。", "02314"],
 '2:12:13':["小林|唱歌|唱得|比|我|好。", "034125", "102345"],
 '2:12:14':["我|现在|坐|地铁|去|公司。", "102345"],
 '2:12:15':["妹妹|小时候|经常|跟妈妈|游泳。", "10234"],
 '2:14:15':["哥哥|每天|跑下去|买|早饭。", "10234"],
 '2:15:12':["姐姐|去年|见|过|他|三次。", "102345"],
 '2:15:13':["姐姐|每个月|坐|两次|飞机。", "10234"],
 '2:15:15':["我们|想|先|在网上|买|门票。", "013245"],
 '3:01:14':["昨天跟我一起拍照的|那个|短头发的|年轻人|是|我弟弟。", "102345"],
 '3:02:12':["今天|你|想|什么时候|来我家|都可以。", "102345"],
 '3:03:12':["今天|帮朋友|搬完家，|我|累坏了。", "30124", "03124"],
 '3:03:13':["她|昨天|八点|就到|新家了。", "12034", "10234"],
 '3:03:15':["我|明天下午|要还|哥哥|的书。", "10234"],
 '3:04:11':["这次旅行|我|一件礼物|也没|买。", "10234"],
 '3:04:15':["司机|一直|在宾馆门口|等|我们。", "02134"],
 '3:05:15':["昨天|我们|爬完了山|就去|咖啡厅了。", "10234"],
 '3:07:11':["妈妈|拿着|新大衣|在门口|等我。", "03124"],
 '3:09:11':["为了|准备下周的比赛，|我们|每天|都练习。", "01324"],
 '3:09:12':["你|看得懂|这篇|中文文章|吗？", "23014"],
 '3:11:12':["看来|他|今天|不来|开会了。", "02134", "20134", "10234"],
 '3:12:12':["一听到|那件事，|她|就|笑起来了。", "20134"],
 '3:12:13':["我|昨天|就等了|五分钟|而已。", "10234"],
 '3:13:13':["请|你|把这些盘子|拿|过来。", "10234"],
 '3:13:15':["直到|十点，|客人|才|回家。", "20134"],
 '3:16:12':["夏天|这家商店|比冬天|晚关门|两个小时。", "10234"],
 '3:17:11':["只有|看清楚要求，|你|才|能做对这道题。", "20134"],
 '3:17:12':["我|以后|要|向做事认真的人|学习。", "10234"],
};
export function applyAssessmentEditorial(lesson:Lesson):Lesson {
 const result=structuredClone(lesson);
 for(const q of result.homework){
  const m=/^hsk([23])-fltrp-2026:l(\d{2}):hw(\d{2})$/.exec(q.id);
  if(!m)continue;
  q.prompt=studentHomeworkPrompt(q,false);
  const order=optionPresentation(q,m);
  if(order)q.choiceOrder=order;
  if(q.part!=='ordering'||!q.tokens||!Array.isArray(q.answer))continue;
  const reviewed=orderingVariants[`${m[1]}:${m[2]}:${m[3]}`];
  if(!reviewed)continue;
  const canonical=q.answer;
  if(canonical.map(i=>q.tokens![i]).join('|')!==reviewed[0])throw Error('排序题词块已变，请重新审校：'+q.id);
  q.acceptedOrders=reviewed.slice(1).map(v=>[...v].map(i=>canonical[Number(i)]!));
 }
 return result;
}
