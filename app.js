import {makeZip} from './zip.js';
import {core,buildSteps} from './shots.js';
import {speak as say,stopSpeech,unlock,beep,shutter,setVoiceEnabled,retryVoiceCheck,onVoiceChange,loadVoices,voiceState} from './voice.js';
import {createPoseGuide} from './pose.js';

const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let stream=null,track=null,imageCapture=null,record=null,chunks=[],photos=[],events=[],steps=[],index=0,run=0,paused=false,finishing=false,phase='idle',deadline=0,remaining=0,videoBytes=0,startedAt=0,endedAt=0,recordMime='',videoBlob=null,videoURL='',wake=null,videoTimer=null,photoUrls=[],settings={},cameraReady=false,extraCount=0,skips=[],speechEnabled=false,recordError='',captureBusy=false,lastFrameTime=0;
const preview=$('preview');
function note(id,text,error=false){$(id).textContent=text;$(id).classList.toggle('error',error);}
const readable=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':Math.round(n/1024)+' KB';
function stamp(ms){const sec=Math.floor(ms/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function refreshStorage(){ $('storage').textContent=photos.length+' photos · '+readable(videoBytes+photos.reduce((a,p)=>a+p.blob.size,0));}
function cancelSpeech(){stopSpeech()}
async function speak(text,opts){if(!speechEnabled)return;setVoiceEnabled(true);return say(text,opts)}

// ---------- Status chips ----------
function chip(id,text,cls){const c=$(id);c.className='chip'+(cls?' '+cls:'');c.lastChild.textContent=text}
onVoiceChange(v=>{
  if(!v.supported){chip('chipVoice','No voice','bad');return}
  if(v.works===false){chip('chipVoice','Voice: beeps only','bad');$('voiceHelp').hidden=false;return}
  $('voiceHelp').hidden=true;
  if(v.works)chip('chipVoice','Voice on','on');else if(v.voicesLoaded&&!v.voice)chip('chipVoice','No English voice','warn');else chip('chipVoice',v.voice?'Voice ready':'Voice','');
});

// ---------- Pose guide ----------
const guide=createPoseGuide({video:preview,canvas:$('overlay'),onUpdate:onPose});
let coachSaid='',coachAt=0,wasOff=false,poseLoadFailed=false;
const poseWanted=()=>$('poseGuide').checked&&!poseLoadFailed;
const currentTarget=()=>phase==='idle'?steps[0]?.target||core[0].target:steps[index]?.target;
async function startGuide(){
  const t=currentTarget();guide.setTarget(t);
  if(!$('poseGuide').checked){guide.stop();$('coach').hidden=true;$('meter').hidden=true;chip('chipPose','Pose guide off','');return}
  $('coach').hidden=false;
  if(!guide.loaded){
    chip('chipPose','Loading pose guide','warn');setCoach('Loading pose guide…','','');
    try{await guide.load()}catch(e){poseLoadFailed=true;chip('chipPose','Pose guide unavailable','bad');setCoach('Pose guide could not load','Showing the outline only. Check your connection; capture still works.','');if(cameraReady)guide.start();return}
  }
  chip('chipPose','Pose guide on','on');
  if(cameraReady)guide.start();
}
function setCoach(text,sub,cls){$('coachText').textContent=text;$('coachSub').textContent=sub||'';$('coach').className='coach'+(cls?' '+cls:'')}
function onPose(st){
  if(!poseWanted())return;
  const t=currentTarget(),free=!t||t.frame==='free';
  $('meter').hidden=free||!st.detected;
  if(!free){$('meterFg').style.strokeDashoffset=String(125.7*(1-st.score));$('meter').classList.toggle('ok',st.ok)}
  const top=st.issues[0];
  if(free)setCoach(st.detected?'Tracking you':'No outline for this shot','Frame this one yourself.','');
  else if(st.ok)setCoach('Pose matches','Hold it there.','good');
  else setCoach(top?.text||'Get into position','Match the outline.','fix');
  coachVoice(st,free);
}
// Speak corrections during the countdown and while waiting for the pose.
function coachVoice(st,free){
  if(!speechEnabled||free||!['countdown','aligning'].includes(phase))return;
  const now=performance.now();
  if(st.ok){if(wasOff&&now-coachAt>1200){wasOff=false;coachSaid='';coachAt=now;speak('Good. Hold still.')}return}
  const top=st.issues[0];if(!top)return;
  const gap=phase==='aligning'?3200:4500;
  if(top.key!==coachSaid&&now-coachAt>1800||now-coachAt>gap){coachSaid=top.key;coachAt=now;wasOff=true;speak(top.text)}
}
$('poseGuide').onchange=()=>{if(cameraReady)startGuide()};
$('covered').onchange=()=>{$('hairRow').hidden=$('covered').checked};

function updateSwitch(){const front=$('facing').value==='user';$('switchCam').textContent=front?'⇄ Rear':'⇄ Selfie';$('switchCam').setAttribute('aria-label',front?'Switch to rear camera':'Switch to selfie camera');preview.classList.toggle('mirrored',front);$('overlay').classList.toggle('mirrored',front)}
function stopTracks(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}track=null;imageCapture=null;preview.srcObject=null;cameraReady=false;$('placeholder').hidden=false;$('start').disabled=true;guide.stop();$('coach').hidden=true;$('meter').hidden=true;chip('chipCam','Camera off','')}
function qualityText(){const s=track?.getSettings?.()||{};const w=preview.videoWidth||s.width,h=preview.videoHeight||s.height;return w&&h?w+' × '+h+' · '+Math.round(s.frameRate||0)+' fps':'Camera ready';}
async function readyFrame(){if(preview.readyState>=2&&preview.videoWidth)return;await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Camera did not return a frame. Try reopening in Chrome.')),10000);preview.addEventListener('loadeddata',()=>{clearTimeout(timer);resolve()},{once:true});});}
async function getCamera(deviceId){
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Open this HTTPS link in Chrome, not an embedded viewer.');
  stopTracks();const res=$('resolution').value,wide=res==='4k'?3840:res==='720'?1280:1920,tall=res==='4k'?2160:res==='720'?720:1080;
  const video={width:{ideal:wide},height:{ideal:tall},frameRate:{ideal:30,max:30},...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{exact:$('facing').value}})};
  try{stream=await navigator.mediaDevices.getUserMedia({video,audio:false});}
  catch(e){if(!['OverconstrainedError','NotFoundError'].includes(e.name)||deviceId)throw e;const wanted=$('facing').value,available=await navigator.mediaDevices.enumerateDevices(),match=available.find(d=>d.kind==='videoinput'&&d.deviceId&&(wanted==='user'?/front|selfie|user/i:/back|rear|environment/i).test(d.label));if(match)stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:match.deviceId},width:{ideal:wide},height:{ideal:tall}},audio:false});else stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:wide},height:{ideal:tall}},audio:false});}
  track=stream.getVideoTracks()[0];const actual=track.getSettings?.().facingMode;if(actual==='user'||actual==='environment')$('facing').value=actual;updateSwitch();preview.srcObject=stream;await preview.play();await readyFrame();
  try{if(track.getCapabilities?.().focusMode?.includes('continuous'))await track.applyConstraints({advanced:[{focusMode:'continuous'}]});}catch{}
  if('ImageCapture' in window){try{imageCapture=new ImageCapture(track)}catch{}}
  $('quality').textContent=qualityText();$('placeholder').hidden=true;cameraReady=true;$('start').disabled=false;chip('chipCam','Camera on','on');startGuide();
  const cams=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');$('lens').replaceChildren();for(const [i,d] of cams.entries()){const op=document.createElement('option');op.value=d.deviceId;op.textContent=d.label||'Camera '+(i+1);$('lens').append(op)}$('lens').value=track.getSettings().deviceId||cams[0]?.deviceId||'';$('lensRow').hidden=cams.length<2;
  const caps=track.getCapabilities?.()||{};if(caps.zoom&&caps.zoom.max>caps.zoom.min){$('zoomRow').hidden=false;Object.assign($('zoom'),{min:caps.zoom.min,max:caps.zoom.max,step:caps.zoom.step||.1,value:track.getSettings().zoom||caps.zoom.min});$('zoomVal').textContent=Number($('zoom').value).toFixed(1)+'×'}else $('zoomRow').hidden=true;
  note('setupStatus',qualityText()+'. Preview ready. '+(imageCapture?'Native photo API available.':'Stills will use the actual camera stream.')+(window.speechSynthesis?'':' Voice guidance is unavailable in this browser; beeps and the visible countdown still work.'));
  track.addEventListener('ended',()=>{if(phase!=='idle'&&!finishing&&phase!=='review'){recordError='Camera stream ended unexpectedly. Export what was captured and restart.';finishSession();}else if(!finishing){cameraReady=false;$('start').disabled=true;note('setupStatus','Camera disconnected; enable it again.',true)}});
}
async function enable(deviceId){$('switchCam').disabled=true;$('enable').disabled=true;$('start').disabled=true;note('setupStatus','Opening camera…');try{await getCamera(deviceId);$('enable').textContent='Reconnect camera';}catch(e){stopTracks();note('setupStatus',e.name==='NotAllowedError'?'Camera permission denied. Allow it in Chrome site settings and retry.':e.name==='NotFoundError'?'No camera found. Open this page on your phone and check Chrome’s camera permissions.':e.message||'Camera unavailable.',true)}finally{$('enable').disabled=false;$('switchCam').disabled=false}}
$('enable').onclick=()=>{unlock();loadVoices();enable()};$('lens').onchange=()=>enable($('lens').value);$('facing').onchange=()=>{updateSwitch();if(cameraReady)enable()};$('resolution').onchange=()=>{if(cameraReady)enable()};$('switchCam').onclick=()=>{unlock();if($('switchCam').disabled)return;$('facing').value=$('facing').value==='user'?'environment':'user';updateSwitch();enable()};updateSwitch();
$('zoom').oninput=async()=>{if(!track)return;const zoom=+($('zoom').value);try{await track.applyConstraints({advanced:[{zoom}]});$('zoomVal').textContent=zoom.toFixed(1)+'×'}catch{note('setupStatus','This lens does not support the selected zoom.',true)}};
$('voiceTest').onclick=async()=>{
 unlock();retryVoiceCheck();speechEnabled=true;$('voice').checked=true;setVoiceEnabled(true);
 if(!('speechSynthesis' in window)){beep();note('setupStatus','This browser has no speech. You will hear beeps instead.',true);return}
 note('setupStatus','Speaking a test line. Turn up media volume if you hear nothing.');
 await loadVoices();
 await speak('Pose capture is ready. I will guide you through each pose, and tell you if something needs fixing.');
 const v=voiceState();
 if(v.works===false)note('setupStatus','Your phone did not speak. Follow the steps below to install an English voice. Beeps will be used until then.',true);
 else note('setupStatus','Voice works'+(v.voice?' ('+v.voice+')':'')+'. You are ready.');
};
$('voice').onchange=()=>{speechEnabled=$('voice').checked;setVoiceEnabled(speechEnabled)};
async function keepAwake(){if(!navigator.wakeLock||document.hidden)return;try{wake=await navigator.wakeLock.request('screen')}catch{}}
function chooseRecorder(media){
 const types=$('mic').checked?['video/mp4;codecs=avc1,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']:['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
 const px=preview.videoWidth*preview.videoHeight,bits=px>3e6?12000000:px>1.2e6?4000000:2500000; // ~90, ~30, ~19 MB a minute
 for(const mimeType of [...types,'']){if(mimeType&&!MediaRecorder.isTypeSupported(mimeType))continue;try{return new MediaRecorder(media,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:bits})}catch{}}
 throw Error('This browser cannot record the camera stream. Try Chrome.');
}
function log(type,data={}){events.push({type,timeSeconds:+((performance.now()-startedAt)/1000).toFixed(3),...data})}
$('start').onclick=async()=>{
 unlock();if(!cameraReady||!track||$('start').disabled)return;$('start').disabled=true; $('enable').disabled=true;note('setupStatus','Starting your capture session…');speechEnabled=$('voice').checked;setVoiceEnabled(speechEnabled);cancelSpeech();
 try{
  if(!('MediaRecorder' in window))throw Error('Video recording is not available. Open the page in Chrome.');
  if($('mic').checked){try{const m=await navigator.mediaDevices.getUserMedia({audio:true});m.getAudioTracks().forEach(t=>stream.addTrack(t))}catch(e){throw Error('Microphone unavailable. Turn off microphone recording or grant permission.');}}
  record=chooseRecorder(stream);recordMime=record.mimeType;record.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);videoBytes+=e.data.size;refreshStorage();if(videoBytes>1.6e9&&!finishing){recordError='Video reached the safe on-device export size. Session ended early; download your captures and start again for the remainder.';finishSession()}}};record.onerror=e=>{recordError=e.error?.message||'Video recording encountered an error.';finishSession()};record.onstop=()=>{if(!finishing){recordError='Video recorder stopped unexpectedly.';finishSession()}};
  steps=buildSteps({glasses:$('glasses').checked,outfit:$('outfit').checked,orbit:$('orbit').checked,hairType:$('hairType').value,covered:$('covered').checked});lastShot=null;$('retake').hidden=true;index=0;paused=false;finishing=false;settings={requestedResolution:$('resolution').value,actualTrack:track.getSettings(),nativePhotoRequested:$('native').checked,microphone:stream.getAudioTracks().length>0,poseDelay:+$('delay').value,repositionDelay:+$('transition').value,optionalOutfit:$('outfit').checked,optionalGlasses:$('glasses').checked,extraOrbit:$('orbit').checked,hairType:$('covered').checked?null:$('hairType').value,headCovering:$('covered').checked,poseGuide:$('poseGuide').checked,waitForPose:$('waitPose').checked,videoBitrate:record.videoBitsPerSecond};
  record.start(2000);startedAt=performance.now();log('record-start');phase='running';$('setup').hidden=true;$('session').hidden=false;$('switchCam').hidden=true;$('recording').hidden=false;$('view').classList.add('active');document.body.classList.add('running');await keepAwake();
  videoTimer=setInterval(()=>{$('recordTime').textContent='REC '+stamp(performance.now()-startedAt);$('quality').textContent=qualityText();},500);await nextStep();
 }catch(e){if(record?.state==='recording'){record.stop()}record=null;if(stream)stream.getAudioTracks().forEach(t=>{stream.removeTrack(t);t.stop()});note('setupStatus',e.message||'Could not record.',true);$('start').disabled=false;$('enable').disabled=false}
};
function updatePose(){
 const st=steps[index];$('group').textContent=st.group;$('stepNum').textContent='Step '+(index+1)+' of '+steps.length;$('completedCount').textContent=photos.length+' photos';
 $('progressBar').style.width=(index/steps.length*100)+'%';$('poseTitle').textContent=st.title;$('poseText').textContent=st.instruction;
 $('captureNow').textContent=st.videoOnly?'Complete orbit now':'Capture now';$('nextPose').textContent=steps[index+1]?'Next: '+steps[index+1].group+' · '+steps[index+1].title:'Last step.';$('countdown').textContent='';guide.setTarget(st.target);coachSaid='';wasOff=false;
}
async function nextStep(){
 if(finishing)return;if(index>=steps.length){await finishSession();return}
 const token=++run;paused=false;$('pause').textContent='Pause';phase='prompt';updatePose();const st=steps[index];log('pose-prompt',{id:st.id,title:st.title});$('phaseText').textContent='Listen, then get into position.';note('sessionStatus',st.transition?'Repositioning step: extra time is allowed.':'Hold steady when the countdown ends.');
 await speak(st.group+'. '+st.title+'. '+st.instruction);if(token!==run||finishing||paused)return;
 beginCountdown((st.transition?settings.repositionDelay:settings.poseDelay)+(st.extra||0),token);
}
function beginCountdown(seconds,token){phase='countdown';remaining=seconds;deadline=performance.now()+seconds*1000;$('phaseText').textContent='Get ready. Hold still when the countdown ends.';tick(token)}
async function tick(token){
 let lastBeep=null,spoken=false;
 while(token===run&&!paused&&!finishing){
  remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));$('countdown').textContent=remaining?String(remaining):'';
  if(remaining<=3&&remaining>0&&remaining!==lastBeep){lastBeep=remaining;beep(remaining===1?1046:784,.09)}
  const st=steps[index],guided=poseWanted()&&guide.loaded&&st?.target&&st.target.frame!=='free';
  if(remaining===3&&!spoken){spoken=true;if(!guided||guide.state.ok)speak('Hold still.')}
  if(remaining===0){if(st.videoOnly){await orbit(token)}else if(guided&&$('waitPose').checked&&!guide.state.ok){await align(token)}else await takeShot(token);return}await sleep(120);
 }
}
// Countdown ended but the pose is off: coach until it matches (held briefly), up to 12 seconds.
async function align(token){
 phase='aligning';$('phaseText').textContent='Almost. Follow the correction to match the outline.';log('align-start',{id:steps[index].id,issues:guide.state.issues.map(i=>i.key)});
 coachAt=0;coachSaid='';
 const limit=performance.now()+12000;let goodSince=0;
 while(token===run&&!paused&&!finishing){
  const now=performance.now(),left=Math.ceil((limit-now)/1000);
  $('countdown').textContent='';
  if(guide.state.ok){if(!goodSince)goodSince=now;if(now-goodSince>700)break}else goodSince=0;
  if(now>=limit){log('align-timeout',{id:steps[index].id});break}
  if(left<=3)$('phaseText').textContent='Taking the photo in '+left+'…';
  await sleep(100);
 }
 if(token===run&&!paused&&!finishing)await takeShot(token);
}
async function orbit(token){
 if(token!==run||finishing||paused)return;phase='orbit';const st=steps[index];log('orbit-start',{id:st.id});$('phaseText').textContent='Slowly circle the subject. Video is recording.';await speak('Begin the slow orbit now.');if(token!==run||finishing||paused)return;deadline=performance.now()+st.duration*1000;
 while(token===run&&!paused&&!finishing){remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));$('countdown').textContent=remaining?String(remaining):'';if(!remaining){log('orbit-end',{id:st.id});index++;await nextStep();return}await sleep(200)}
}
const suffix=mime=>mime.includes('png')?'png':mime.includes('webp')?'webp':mime.includes('heic')?'heic':'jpg';
async function canvasShot(){await readyFrame();const c=document.createElement('canvas');c.width=preview.videoWidth;c.height=preview.videoHeight;c.getContext('2d',{alpha:false}).drawImage(preview,0,0,c.width,c.height);return {blob:await new Promise((res,rej)=>c.toBlob(x=>x?res(x):rej(Error('Snapshot failed')),'image/jpeg',.98)),width:c.width,height:c.height,source:'video-frame'};}
async function nativeShot(){
 if(settings.nativePhotoRequested&&imageCapture){
  try{let options={fillLightMode:'off'};try{const c=await imageCapture.getPhotoCapabilities();if(c.imageWidth?.max)options.imageWidth=c.imageWidth.max;if(c.imageHeight?.max)options.imageHeight=c.imageHeight.max;}catch{}let blob;try{blob=await imageCapture.takePhoto(options)}catch{blob=await imageCapture.takePhoto()}
   if(!blob?.size)throw Error('Empty photo');let width=null,height=null;try{const b=await createImageBitmap(blob);width=b.width;height=b.height;b.close()}catch{}return{blob,width,height,source:'native-photo'};
  }catch{}
 }
 return canvasShot();
}
async function takeShot(token){
 if(token!==run||finishing||captureBusy)return;captureBusy=true;phase='capturing';const st=steps[index],timeSeconds=+((performance.now()-startedAt)/1000).toFixed(3);$('countdown').textContent='●';$('phaseText').textContent='Capturing…';
 try{const photo=await nativeShot();if(token!==run||finishing)return;const slug=st.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');const file=st.id+'_'+st.group.toLowerCase().replace(/ /g,'-')+'_'+slug+'.'+suffix(photo.blob.type);
 const ps=guide.state,guided=poseWanted()&&guide.loaded&&st.target&&st.target.frame!=='free';photos.push({...photo,id:st.id,group:st.group,title:st.title,name:file,timeSeconds,poseMatched:guided?!!ps.ok:null,poseIssues:guided?ps.issues.map(i=>i.text):[]});log('photo',{id:st.id,file,source:photo.source,width:photo.width,height:photo.height,poseMatched:guided?!!ps.ok:null});refreshStorage();shutter();$('flash').classList.add('on');setTimeout(()=>$('flash').classList.remove('on'),160);$('countdown').textContent='✓';$('phaseText').textContent='Captured.';note('sessionStatus',(photo.width||'?')+' × '+(photo.height||'?')+' · '+(photo.source==='native-photo'?'Native still':'Full-size video frame'));captureBusy=false;if(!speechEnabled||!voiceState().works)beep(1200,.12);lastShot={index,id:st.id,title:st.title};$('retake').textContent='↺ Retake '+st.title.toLowerCase();await speak('Got it.');await sleep(500);if(token===run&&!finishing){index++;$('retake').hidden=index>=steps.length;await nextStep();}
 }catch(e){if(token===run&&!finishing){note('sessionStatus','Photo failed. '+(e.message||'Try again.')+' Tap Resume or Capture now.',true);paused=true;$('pause').textContent='Resume';$('countdown').textContent='';phase='paused'}}finally{if(token===run||finishing)captureBusy=false;}
}
$('pause').onclick=()=>{
 if(finishing||captureBusy)return;
 if(!paused){remaining=Math.max(1,Math.ceil((deadline-performance.now())/1000)||settings.poseDelay);paused=true;++run;cancelSpeech();$('pause').textContent='Resume';$('countdown').textContent='';$('phaseText').textContent='Paused. Video still recording.';log('pause',{id:steps[index]?.id})}else{paused=false;log('resume',{id:steps[index]?.id});nextStep()}
};
$('repeat').onclick=()=>{if(!captureBusy&&!finishing){++run;cancelSpeech();nextStep()}};
$('extra').onclick=()=>{if(!paused&&!finishing&&['countdown','orbit'].includes(phase)){deadline+=10000;note('sessionStatus','Added 10 seconds.')}else note('sessionStatus','Use +10 sec once the countdown begins.')};
// Retake the photo just taken: drop it and go back to that pose.
let lastShot=null;
$('retake').onclick=()=>{
 if(finishing||captureBusy||!lastShot)return;
 const i=photos.map(p=>p.id).lastIndexOf(lastShot.id);if(i>=0)photos.splice(i,1);
 log('retake',{id:lastShot.id});refreshStorage();++run;cancelSpeech();index=lastShot.index;lastShot=null;$('retake').hidden=true;
 note('sessionStatus','Retaking. The earlier photo was discarded.');nextStep();
};
$('skip').onclick=()=>{if(finishing||captureBusy)return;$('retake').hidden=true;lastShot=null;const st=steps[index];skips.push(st.id);log('skip',{id:st.id});++run;cancelSpeech();index++;nextStep()};
$('captureNow').onclick=()=>{if(finishing||captureBusy)return;const token=++run;paused=false;cancelSpeech();if(steps[index].videoOnly){log('orbit-manual-complete',{id:steps[index].id});index++;nextStep()}else takeShot(token)};
$('finish').onclick=()=>{if(!finishing)finishSession()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!finishing&&phase!=='idle'&&phase!=='review'&&!paused&&!captureBusy){$('pause').click();note('sessionStatus','Tab hidden. Poses paused; recording may be suspended by your phone. Return and resume.',true)}else if(!document.hidden&&record?.state==='recording')keepAwake()});
window.addEventListener('beforeunload',e=>{if((record?.state==='recording'||photos.length||chunks.length)&&!exported){e.preventDefault();e.returnValue='';}});
let exported=false;
async function finishSession(){
 if(finishing)return;finishing=true;++run;cancelSpeech();phase='review';document.body.classList.remove('running');guide.setTarget(null);endedAt=performance.now();log('record-end');clearInterval(videoTimer);$('recording').hidden=true;$('countdown').textContent='';$('session').hidden=true;$('review').hidden=false;$('review').scrollIntoView({behavior:'smooth'});note('exportStatus','Finalizing video…');
 if(record&&record.state!=='inactive')await new Promise(resolve=>{record.addEventListener('stop',resolve,{once:true});try{record.stop()}catch{resolve()}setTimeout(resolve,8000)});
 if(captureBusy){const limit=performance.now()+5000;while(captureBusy&&performance.now()<limit)await sleep(100)}
 if(chunks.length){videoBlob=new Blob(chunks,{type:recordMime||chunks[0].type||'video/webm'});videoURL=URL.createObjectURL(videoBlob);$('videoReview').src=videoURL;$('videoWrap').hidden=false;}
 stopTracks();if(wake){try{await wake.release()}catch{}wake=null}
 $('quality').textContent='Camera stopped';$('summary').textContent=photos.length+' photos · '+(videoBlob?stamp(endedAt-startedAt)+' reference video · '+readable(videoBlob.size):'no video captured')+(skips.length?' · '+skips.length+' skipped':'')+'.';
 const gal=$('gallery');gal.replaceChildren();for(const p of photos){const div=document.createElement('div');div.className='shot';const img=document.createElement('img');img.src=URL.createObjectURL(p.blob);photoUrls.push(img.src);img.alt=p.group+' '+p.title;const desc=document.createElement('div');desc.textContent=p.id+' '+p.title;const small=document.createElement('small');small.textContent=(p.width||'?')+'×'+(p.height||'?')+' · '+(p.source==='native-photo'?'Still':'Frame')+(p.poseMatched===false?' · pose off':p.poseMatched?' · pose ✓':'');if(p.poseMatched===false){small.classList.add('miss');small.title=p.poseIssues.join('; ')}desc.append(small);const button=document.createElement('button');button.textContent='Save photo';button.onclick=()=>download(p.blob,p.name);div.append(img,desc,button);gal.append(div)}
 note('exportStatus',recordError||'Ready. Download the ZIP before closing this tab. Media stays on your phone.',!!recordError);$('zip').disabled=!photos.length&&!videoBlob;
 speechEnabled=$('voice').checked;await speak('Session complete. Review and download your photographs and video.');
}
// Optional answers from the setup screen, saved in the ZIP.
function aboutYou(){const v=id=>$(id).value.trim()||null;return {height:v('height'),strandCount:v('strands'),tattoos:v('tattoos'),hairType:$('covered').checked?'head covering':$('hairType').value}}
function aboutText(){const a=aboutYou(),lines=[['Height',a.height],['Strand count',a.strandCount],['Tattoos',a.tattoos],['Hair',a.hairType]].filter(([,x])=>x).map(([k,x])=>k+': '+x);return lines.length?'\n\nAbout the subject\n'+lines.join('\n'):''}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);}
function vidName(){return 'reference-continuous.'+((videoBlob?.type||'').includes('mp4')?'mp4':'webm')}
$('downloadVideo').onclick=()=>{if(videoBlob)download(videoBlob,vidName())};
$('zip').onclick=async()=>{
 if(!$('zip').disabled){$('zip').disabled=true;try{
 const folder='pose-reference/',manifest={createdAt:new Date().toISOString(),settings,complete:!recordError&&index>=steps.length,recordingError:recordError||null,video:videoBlob?{file:vidName(),mimeType:videoBlob.type,durationSeconds:+((endedAt-startedAt)/1000).toFixed(2),sizeBytes:videoBlob.size}:null,about:aboutYou(),photos:photos.map(({blob,...p})=>({...p,bytes:blob.size,mimeType:blob.type})),skips,events,plannedSteps:steps};
 const files=photos.map(p=>({name:folder+'photos/'+p.name,blob:p.blob}));
 if(videoBlob)files.push({name:folder+vidName(),blob:videoBlob});
 files.push({name:folder+'capture-manifest.json',blob:new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'})},{name:folder+'README.txt',blob:new Blob(['3D character reference capture\n\nPhotos are original camera stills when supported, otherwise full-resolution frames of the actual stream. No overlays or filters. See capture-manifest.json for names, timestamps relative to video start, dimensions, settings, skipped poses and optional orbit timing. Video may contain brief camera interruptions during native still capture. Browser quality need not equal the stock phone camera app. Use the video for supplementary reference frames.'+aboutText()],{type:'text/plain'})});
 const result=await makeZip(files,(i,n,name)=>note('exportStatus','Packing '+(i+1)+'/'+n+' · '+name.split('/').pop()+'…'));download(result,'pose-reference-'+new Date().toISOString().slice(0,10)+'.zip');exported=true;note('exportStatus','ZIP download started · '+readable(result.size)+'. Check your Downloads folder before leaving.');
 }catch(e){note('exportStatus','ZIP export failed: '+e.message+'. Download files individually instead.',true)}finally{$('zip').disabled=false}}
};
$('restart').onclick=()=>{if(!exported&&(photos.length||videoBlob)&&!confirm('Start a new session and discard this one without a ZIP?'))return;photoUrls.forEach(u=>URL.revokeObjectURL(u));if(videoURL)URL.revokeObjectURL(videoURL);cancelSpeech();location.reload()};
