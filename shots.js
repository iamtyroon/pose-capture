// target: what the pose guide checks and draws as an outline.
//   frame: 'head' | 'body' | 'hands' | 'free' (free = no outline or checks)
//   yaw: body turn in degrees. 0 front, 90 left side to camera, -90 right side, 45/-45 three-quarter, 180 back.
const s=(id,group,title,instruction,transition=false,target={frame:'free'})=>({id,group,title,instruction,transition,target});
const head=yaw=>({frame:'head',yaw}),body=(yaw,extra={})=>({frame:'body',yaw,arms:true,...extra}),free={frame:'free'};
export const core=[
s('01','Face','Front','Face the camera. Head and shoulders in frame. Neutral expression, mouth closed, dreads off your face. Remove glasses if you wear them.',false,head(0)),
s('02','Face','Left profile','Turn your whole body to your right, a quarter turn, so your left side faces the camera. Keep your head level and eyes looking straight ahead.',false,head(90)),
s('03','Face','Right profile','Turn your whole body to your left, a quarter turn, so your right side faces the camera. Look straight ahead, mouth closed.',false,head(-90)),
s('04','Face','Three-quarter left','Face the camera, then turn halfway to your right. Keep your head level and neutral.',false,head(45)),
s('05','Face','Three-quarter right','Face the camera, then turn halfway to your left. Keep your head level and neutral.',false,head(-45)),
s('06','Dreads','Front','Wear your dreads the way you want them modeled. Face the camera, head and shoulders in frame.',true,head(0)),
s('07','Dreads','Left side','Turn to your right, a quarter turn, to show the dreads on your left side.',false,head(90)),
s('08','Dreads','Right side','Turn to your left, a quarter turn, to show the dreads on your right side.',false,head(-90)),
s('09','Dreads','Back','Turn your back to the camera. Show the entire hairstyle from the rear.',false,head(180)),
s('10','Dreads','Top and partings','Sit down. Reposition the phone above the crown, or ask someone to hold it steady overhead, so the hair partings show.',true,free),
s('11','Full body','Front','Lower the phone to waist height and step back. Face forward, feet in frame, arms slightly away from your body.',true,body(0)),
s('12','Full body','Side','Turn your whole body ninety degrees. Keep arms slightly away and feet in frame.',false,body(90,{eitherSide:true})),
s('13','Full body','Back','Turn your back to the camera, relaxed, arms slightly away, feet visible.',false,body(180)),
s('14','Details','Dread texture','Move closer or reposition the phone. Show a few individual dreads, their thickness, texture and tips.',true,free),
s('15','Details','Natural smile','Face the camera, head and shoulders in frame. Give a natural smile.',true,head(0)),
s('16','Details','Hands and rings','Hold both hands steady, backs facing the camera. Show fingers and any rings clearly.',true,{frame:'hands'}),
s('17','Details','Personal accessories','Show all visible signature accessories: glasses, chain, watch, piercings or tattoos. If you have multiple items, position them where the camera can see them.',true,free)
];
export const glasses=s('05b','Face','Front with glasses','Put on your glasses and face straight ahead. Keep a neutral expression and your dreads off your face.',true,head(0));
export const outfits=[
s('18','Outfit','Front','Wear your first outfit. Face forward and show your whole outfit and shoes.',true,body(0)),
s('19','Outfit','Side','Turn ninety degrees to show the side of the outfit.',false,body(90,{eitherSide:true})),
s('20','Outfit','Back','Turn your back to show the outfit from behind.',false,body(180)),
s('21','Outfit','Shoes side','Reposition the phone closer to your shoes and show their side profile.',true,free),
s('22','Outfit','Shoes front','Show both shoes from the front.',false,free)
];
export const orbitShots=[
{...s('V1','Video','Head-height orbit','Stay still and neutral. Have your helper move the phone slowly around your head at eye height, completing one full circle.',true,free),videoOnly:true,duration:25},
{...s('V2','Video','Full-body orbit','Stay still, with arms slightly away. Have your helper move the phone slowly around your whole body at waist height.',true,free),videoOnly:true,duration:30}
];
