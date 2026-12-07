import type { ActivityField, Copy, TextbookActivity } from './types.ts';

/** Student-view errata only. Keep raw textbook, its hashes and answer-option storage keys. */
const C=(zh:string,vi:string):Copy=>({zh,vi});
const H2='hsk2-fltrp-2026:', H3='hsk3-fltrp-2026:';
const prompts:Record<string,[string,Copy]>={
 [H2+'l09:text3:question1']:['刘明想怎么回家？',C('对话开头，刘明先提议怎么回家？','Lúc bắt đầu cuộc trò chuyện, Lưu Minh đề nghị về nhà bằng cách nào?')],
 [H2+'l12:text2:question1']:['王一飞那里的天气怎么样？',C('电话刚接通时，王一飞说她那里是什么天气？','Khi mới bắt đầu cuộc gọi, Vương Nhất Phi nói thời tiết chỗ mình thế nào?')],
 [H2+'l11:text3:question1']:['白家月现在怎么样了？',C('白家月说，吃药以后头疼有什么变化？','Gia Nguyệt nói sau khi uống thuốc, cơn đau đầu thay đổi thế nào?')],
 [H3+'l17:text2:question2']:['陈天中的爸妈希望他做什么？',C('陈天中的爸妈同意他做什么？','Bố mẹ Trần Thiên Trung đồng ý cho anh làm gì?')],
};
const refs:Record<string,[string,Copy]>={
 [H2+'l13:text4:question2']:['白家月送了王老师漂亮的花。',C('配套答案为“错误”，但录音只说全班同学送了花，不能据此确定白家月个人是否参加。本题不作对错判定。','Đáp án của sách là “Sai”, nhưng bản thu chỉ nói cả lớp tặng hoa, không cho biết riêng Gia Nguyệt có tham gia hay không. Câu này không chấm đúng sai.')],
 [H3+'l01:text1:question1']:['刘明和王一雪在做什么？',C('教材答案是“看手机”。录音中两人在谈论外貌，但没有说是用手机看的；仅凭这段录音不能确定，因此本题不作对错判定。','Đáp án của giáo trình là “xem điện thoại”. Hai người nói về ngoại hình nhưng không nói rằng họ đang xem trên điện thoại. Chỉ nghe bản thu thì chưa đủ căn cứ; câu này không chấm đúng sai.')],
};
export function listeningActivityDisplay(a:TextbookActivity):TextbookActivity{
 let changed=false;
 const fields=a.fields.map(f=>{
   const id=f.targetRef??'',p=prompts[id], ref=refs[id];
   if(p&&p[0]===f.prompt.zh){changed=true;return {...f,prompt:p[1]};}
   if(ref&&ref[0]===f.prompt.zh&&f.assessment==='official'){changed=true;return {...f,assessment:'reference' as const,referenceAnswer:ref[1]};}
   return f;
 });
 return changed?{...a,fields}:a;
}
const libraryKey=H3+'l14:text2:question2';
export function listeningOptionDisplay(f:ActivityField, option:Copy):Copy{
 return f.targetRef===libraryKey && option.zh==='上网借电子书'
   ?C('上网看看有没有电子书','Lên mạng xem có sách điện tử không'):option;
}
export function listeningFeedbackDisplay(f:ActivityField, token:string):string{
 return listeningOptionDisplay(f,C(token,token)).zh;
}
