// Shot list. Keep the ids: the reference skill reads files by shot number.
// target: what the pose guide checks and draws as an outline.
//   frame: 'head' | 'body' | 'hands' | 'free' (free = no outline or checks)
//   yaw: body turn in degrees. 0 front, 90 left side to camera, -90 right side, 45/-45 three-quarter, 180 back.
//   extra: seconds added to this shot's countdown (time to step back).
const s=(id,group,title,instruction,transition=false,target={frame:'free'},more={})=>({id,group,title,instruction,transition,target,...more});
const head=yaw=>({frame:'head',yaw}),body=(yaw,extra={})=>({frame:'body',yaw,arms:true,...extra}),free={frame:'free'};
const SHOES=' Check that your shoes are in the picture.';

// Shot 14 close-up depends on the hair type.
export const hairTypes={
  locs:{label:'Locs',title:'Loc close-up',text:'Move closer or reposition the phone. Show a few individual locs: their thickness, texture and tips.'},
  braids:{label:'Braids or twists',title:'Braid pattern',text:'Move closer or reposition the phone. Show the braid pattern and the partings between braids.'},
  afro:{label:'Afro or natural',title:'Afro edge',text:'Move closer or reposition the phone. Show the edge of your afro: the outline and where it meets your forehead and temples.'},
  short:{label:'Short or other',title:'Hair texture',text:'Move closer or reposition the phone. Show your hair texture and hairline up close.'}
};

function face(covered){
  const hairOff=covered?'Wear your head covering the way you normally do.':'Keep your hair off your face.';
  return [
    s('01','Face','Front','Face the camera. Head and shoulders in frame. Neutral expression, mouth closed. '+hairOff+' Remove glasses if you wear them.',false,head(0)),
    s('02','Face','Left profile','Turn until your left shoulder points at the camera. Keep your head level and look straight ahead, not at the phone.',false,head(90)),
    s('03','Face','Right profile','Turn until your right shoulder points at the camera. Keep your head level and look straight ahead, mouth closed.',false,head(-90)),
    s('04','Face','Three-quarter left','Face the camera, then turn halfway so your left shoulder comes toward the camera. Keep your head level and neutral.',false,head(45)),
    s('05','Face','Three-quarter right','Face the camera, then turn halfway so your right shoulder comes toward the camera. Keep your head level and neutral.',false,head(-45))
  ];
}
const hair=[
  s('06','Hair','Front','Wear your hair the way you want it modeled. Face the camera, head and shoulders in frame.',true,head(0)),
  s('07','Hair','Left side','Turn until your left shoulder points at the camera, to show the hair on your left side.',false,head(90)),
  s('08','Hair','Right side','Turn until your right shoulder points at the camera, to show the hair on your right side.',false,head(-90)),
  s('09','Hair','Back','Turn your back to the camera. Show the whole hairstyle from behind.',false,head(180)),
  s('24','Hair','Hanging forward','Stand side-on to the camera, then bend forward from the waist and let your hair hang down freely. Hold still.',true,free),
  s('10','Hair','Top and partings','Sit down. Reposition the phone above the crown, or ask someone to hold it steady overhead, so the partings show.',true,free)
];
const fullBody=[
  s('11','Full body','Front','Lower the phone to waist height and step back. Face forward, arms slightly away from your body.'+SHOES,true,body(0),{extra:15}),
  s('12','Full body','Side','Turn until one shoulder points at the camera. Keep arms slightly away.'+SHOES,false,body(90,{eitherSide:true}),{extra:8}),
  s('13','Full body','Back','Turn your back to the camera, relaxed, arms slightly away.'+SHOES,false,body(180),{extra:8}),
  s('23','Full body','Arms out','Face the camera and hold both arms straight out to the sides at shoulder height, palms down.'+SHOES,false,body(0,{arms:'out'}),{extra:8})
];
function details(hairType,covered){
  const h=hairTypes[hairType]||hairTypes.locs;
  return [
    ...(covered?[]:[s('14','Details',h.title,h.text,true,free)]),
    s('15','Details','Natural smile','Face the camera, head and shoulders in frame. Give a natural smile.',true,head(0)),
    s('16','Details','Hands and rings','Hold both hands steady, backs facing the camera. Show fingers and any rings clearly.',true,{frame:'hands'}),
    s('17','Details','Personal accessories','Show all visible signature accessories: glasses, chain, watch, piercings or tattoos. If you have multiple items, position them where the camera can see them.',true,free)
  ];
}
export const glasses=s('05b','Face','Front with glasses','Put on your glasses and face straight ahead. Keep a neutral expression.',true,head(0));
export const outfits=[
  s('18','Outfit','Front','Wear your first outfit. Face forward and show your whole outfit.'+SHOES,true,body(0),{extra:15}),
  s('19','Outfit','Side','Turn until one shoulder points at the camera to show the side of the outfit.'+SHOES,false,body(90,{eitherSide:true}),{extra:8}),
  s('20','Outfit','Back','Turn your back to show the outfit from behind.'+SHOES,false,body(180),{extra:8}),
  s('21','Outfit','Shoes side','Reposition the phone closer to your shoes and show their side profile.',true,free),
  s('22','Outfit','Shoes front','Show both shoes from the front.',false,free)
];
export const orbitShots=[
  {...s('V1','Video','Head-height orbit','Stay still and neutral. Have your helper move the phone slowly around your head at eye height, completing one full circle.',true,free),videoOnly:true,duration:25},
  {...s('V2','Video','Full-body orbit','Stay still, with arms slightly away. Have your helper move the phone slowly around your whole body at waist height.',true,free),videoOnly:true,duration:30}
];

// Session order. A head covering skips the hair shots (06–10, 24) and the hair close-up (14).
export function buildSteps({glasses:withGlasses=false,outfit=false,orbit=false,hairType='locs',covered=false}={}){
  return [
    ...face(covered),
    ...(withGlasses?[glasses]:[]),
    ...(covered?[]:hair),
    ...fullBody,
    ...details(hairType,covered),
    ...(outfit?outfits:[]),
    ...(orbit?orbitShots:[])
  ];
}
// First shot, for the outline shown before a session starts.
export const core=face(false);
