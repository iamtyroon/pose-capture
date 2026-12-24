const s=(id,group,title,instruction,transition=false)=>({id,group,title,instruction,transition});
export const core=[
s('01','Face','Front','Face the camera. Head and shoulders in frame. Neutral expression, mouth closed, dreads off your face. Remove glasses if you wear them.'),
s('02','Face','Left profile','Turn your whole body ninety degrees to show your left side. Keep your head level and eyes looking straight ahead.'),
s('03','Face','Right profile','Turn to show your right side. Look straight ahead, mouth closed.'),
s('04','Face','Three-quarter left','Turn halfway between front and left profile. Keep your head level and neutral.'),
s('05','Face','Three-quarter right','Turn halfway between front and right profile. Keep your head level and neutral.'),
s('06','Dreads','Front','Wear your dreads the way you want them modeled. Face the camera, head and shoulders in frame.',true),
s('07','Dreads','Left side','Turn ninety degrees to show the dreads on your left side.'),
s('08','Dreads','Right side','Turn ninety degrees to show the dreads on your right side.'),
s('09','Dreads','Back','Turn your back to the camera. Show the entire hairstyle from the rear.'),
s('10','Dreads','Top and partings','Sit down. Reposition the phone above the crown, or ask someone to hold it steady overhead, so the hair partings show.',true),
s('11','Full body','Front','Lower the phone to waist height and step back. Face forward, feet in frame, arms slightly away from your body.',true),
s('12','Full body','Side','Turn your whole body ninety degrees. Keep arms slightly away and feet in frame.'),
s('13','Full body','Back','Turn your back to the camera, relaxed, arms slightly away, feet visible.'),
s('14','Details','Dread texture','Move closer or reposition the phone. Show a few individual dreads, their thickness, texture and tips.',true),
s('15','Details','Natural smile','Face the camera, head and shoulders in frame. Give a natural smile.',true),
s('16','Details','Hands and rings','Hold both hands steady, backs facing the camera. Show fingers and any rings clearly.',true),
s('17','Details','Personal accessories','Show all visible signature accessories: glasses, chain, watch, piercings or tattoos. If you have multiple items, position them where the camera can see them.',true)
];
export const glasses=s('05b','Face','Front with glasses','Put on your glasses and face straight ahead. Keep a neutral expression and your dreads off your face.',true);
export const outfits=[
s('18','Outfit','Front','Wear your first outfit. Face forward and show your whole outfit and shoes.',true),
s('19','Outfit','Side','Turn ninety degrees to show the side of the outfit.'),
s('20','Outfit','Back','Turn your back to show the outfit from behind.'),
s('21','Outfit','Shoes side','Reposition the phone closer to your shoes and show their side profile.',true),
s('22','Outfit','Shoes front','Show both shoes from the front.')
];
export const orbitShots=[
{...s('V1','Video','Head-height orbit','Stay still and neutral. Have your helper move the phone slowly around your head at eye height, completing one full circle.',true),videoOnly:true,duration:25},
{...s('V2','Video','Full-body orbit','Stay still, with arms slightly away. Have your helper move the phone slowly around your whole body at waist height.',true),videoOnly:true,duration:30}
];
