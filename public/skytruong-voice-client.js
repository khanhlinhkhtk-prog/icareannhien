/** SkyTruong Voice browser client. Host this module in your own application.
 * createSession() must call YOUR backend; long-lived API keys never belong here.
 * Input text or PCM16 mono 24 kHz; output skytruong.tts.audio PCM16 mono 48 kHz.
 */
export class SkyTruongVoice {
  /** @param {{createSession:()=>Promise<any>,onEvent?:(event:any)=>void,onError?:(error:Error)=>void,playAudio?:boolean}} options */
  constructor({createSession,onEvent=()=>{},onError=()=>{},playAudio=true}) {
    if(typeof createSession!=="function")throw Error("createSession is required");
    Object.assign(this,{createSession,onEvent,onError,playAudio,sources:new Set(),cancelled:new Set(),muted:false,epoch:0});
  }
  async start({input="audio",cough=false}={}) {
    if(input!=="audio"&&input!=="text")throw Error("input must be audio or text");
    if(this.starting||this.socket)throw Error("A voice session is already open");
    this.starting=true;const epoch=++this.epoch;
    try {
      if(this.playAudio!==false||input==="audio"){
      this.context=new AudioContext({sampleRate:48000,latencyHint:"interactive"});
      await this.context.resume();
      if(this.context.sampleRate!==48000)throw Error("48 kHz Web Audio is required");
      }
      let stream;
      if(input==="audio"){
        stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:!cough,noiseSuppression:!cough,autoGainControl:!cough,channelCount:1},video:false});
        if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());throw Error("Voice start cancelled")}
        this.stream=stream;
      }
      const session=await this.createSession();
      if(epoch!==this.epoch)throw Error("Voice start cancelled");
      const url=new URL(session.url);
      if(url.protocol!=="wss:"||url.hostname!=="api.skytruong.com"||(url.port&&url.port!=="443")||url.pathname!=="/v1/realtime"||url.username||url.password||url.hash||url.searchParams.get("model")!=="gpt-realtime-2.1"||!String(session.value).startsWith("ek_sky_ref_"))throw Error("Invalid SkyTruong voice session");
      this.socket=new WebSocket(url.href,["realtime","openai-insecure-api-key."+session.value]);
      this.socket.onmessage=e=>{if(epoch===this.epoch)this.handle(e.data)};
      this.socket.onerror=()=>{if(epoch===this.epoch)this.fail(Error("Voice connection failed"))};
      this.socket.onclose=()=>{if(epoch===this.epoch){this.close();this.onEvent({type:"skytruong.client.closed"})}};
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("Voice connection timeout")),15000);
        const ready=e=>{try{if(JSON.parse(e.data).type==="session.updated"){clearTimeout(timeout);this.socket?.removeEventListener("message",ready);resolve()}}catch{}};
        this.socket.addEventListener("message",ready);
        this.socket.addEventListener("error",()=>{clearTimeout(timeout);reject(Error("Voice connection failed"))},{once:true});
        this.socket.addEventListener("close",()=>{clearTimeout(timeout);reject(Error("Voice connection closed"))},{once:true});
      });
      if(epoch!==this.epoch)throw Error("Voice start cancelled");
      if(input==="audio"){
      await this.context.audioWorklet.addModule(new URL('./audio-capture.js',import.meta.url));
      if(epoch!==this.epoch)throw Error("Voice start cancelled");
      this.capture=new AudioWorkletNode(this.context,"skytruong-api-capture");
      this.input=this.context.createMediaStreamSource(stream);this.silent=this.context.createGain();this.silent.gain.value=0;
      this.input.connect(this.capture);this.capture.connect(this.silent);this.silent.connect(this.context.destination);
      this.captureVersion=0;
      this.capture.port.onmessage=({data})=>{
        if(epoch!==this.epoch||this.muted||data.version!==this.captureVersion||this.socket?.readyState!==WebSocket.OPEN)return;
        if(this.socket.bufferedAmount>256000){this.fail(Error("Voice input cannot keep up"));return}
        let binary="";for(const byte of new Uint8Array(data.bytes))binary+=String.fromCharCode(byte);
        this.send({type:"input_audio_buffer.append",audio:btoa(binary)});
      };
      }
      this.starting=false;this.onEvent({type:"skytruong.client.ready"});
    } catch(error){if(epoch===this.epoch)this.close();throw error}
  }
  send(event){if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(event))}
  handle(raw){
    let event;try{event=JSON.parse(raw)}catch{this.fail(Error("Invalid voice event"));return}
    if(event.type==="response.created"){this.activeResponse=event.response?.id;this.latestResponse=this.activeResponse;this.responseBusy=true;this.awaitingResponse=false;this.cancelling=false;this.cancelEventID=null;if(this.pendingResponse&&!this.cancelling){this.cancelled.add(this.activeResponse);this.cancelling=true;this.cancelEventID='cancel_'+crypto.randomUUID();this.send({type:'response.cancel',response_id:this.activeResponse,event_id:this.cancelEventID});}}
    if(event.type==="response.done"&&event.response?.id===this.activeResponse&&!this.awaitingResponse){this.responseBusy=false;this.activeResponse=null;this.cancelling=false;this.flushResponse();}
    if(event.type==='error'){
      if(event.error?.code==='response_cancel_not_active'){if(this.cancelling&&!this.awaitingResponse&&(!event.error.event_id||event.error.event_id===this.cancelEventID)){this.responseBusy=false;this.activeResponse=null;this.cancelling=false;this.flushResponse();}return;}
      const error=Error(event.error?.message||'Voice provider error');error.code=event.error?.code;this.onError(error);
    }
    if(event.type==='skytruong.tts.error'){const error=Error('Voice speech unavailable: '+(event.code||'tts_unavailable'));error.code=event.code;this.onError(error);}
    if(this.playAudio!==false&&event.type==="skytruong.tts.audio_done"&&!this.cancelled.has(event.response_id)&&(event.response_id===this.playbackResponse||(!this.playbackResponse&&event.response_id===this.latestResponse))){this.audioDoneResponse=event.response_id;this.audioDrained();}
    if(event.type==="skytruong.tts.audio"){
      try{if(this.playAudio!==false)this.play(event);else{if(event.sample_rate!==48000||typeof event.delta!=="string"||event.delta.length>4*1024*1024)throw Error("Invalid TTS audio format");const binary=atob(event.delta);if(!binary.length||binary.length%2)throw Error("Invalid PCM16 payload")}}catch(error){this.fail(error);return}
    }
    this.onEvent(event);
  }
  play(event){
    if(this.cancelled.has(event.response_id))return;
    if(event.sample_rate!==48000||typeof event.delta!=="string"||event.delta.length>4*1024*1024||typeof event.response_id!=="string")throw Error("Invalid TTS audio format");
    const binary=atob(event.delta);if(!binary.length||binary.length%2)throw Error("Invalid PCM16 payload");
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);
    if(this.playbackResponse!==event.response_id){this.clearPlayback();this.playbackResponse=event.response_id}
    if(!this.context||this.context.state==="closed")return;
    if(this.context.state!=="running")void this.context.resume().catch(()=>this.onError(Error("Press Enable audio to resume playback")));
    const buffer=this.context.createBuffer(1,bytes.length/2,48000),channel=buffer.getChannelData(0);
    for(let i=0;i<channel.length;i++)channel[i]=view.getInt16(i*2,true)/32768;
    const start=Math.max(this.tail||0,this.context.currentTime+.08);
    if(start+buffer.duration-this.context.currentTime>180||this.sources.size>=8192)throw Error("Voice playback buffer exceeded");
    const source=this.context.createBufferSource();source.buffer=buffer;source.connect(this.context.destination);
    source.onended=()=>{source.disconnect();this.sources.delete(source);this.audioDrained()};
    this.sources.add(source);source.start(start);this.tail=start+buffer.duration;
  }
  audioDrained(){if(this.audioDoneResponse&&this.sources.size===0){const id=this.audioDoneResponse;this.audioDoneResponse=null;this.onEvent({type:"skytruong.client.audio_drained",response_id:id})}}
  mute(value=true){
    this.muted=value;this.stream?.getAudioTracks().forEach(track=>{track.enabled=!value});
    this.captureVersion=(this.captureVersion||0)+1;this.capture?.port.postMessage({type:"clear",version:this.captureVersion});this.send({type:"input_audio_buffer.clear"});
  }
  interrupt(){
    this.pendingResponse=false;this.pendingText=null;
    for(const id of [this.activeResponse,this.latestResponse,this.playbackResponse])if(id)this.cancelled.add(id);
    while(this.cancelled.size>256)this.cancelled.delete(this.cancelled.values().next().value);
    if((this.responseBusy||this.latestResponse||this.playbackResponse)&&!this.cancelling&&!this.awaitingResponse){this.cancelling=true;this.cancelEventID='cancel_'+crypto.randomUUID();this.send({type:"response.cancel",response_id:this.activeResponse||this.latestResponse||this.playbackResponse,event_id:this.cancelEventID});}this.send({type:"input_audio_buffer.clear"});this.clearPlayback();
  }
  respond(){this.interrupt();this.pendingResponse=true;this.flushResponse()}
  sendText(text){
    if(typeof text!=="string"||!text.trim()||[...text].length>4000)throw Error("text must contain 1–4000 Unicode characters");
    if(this.starting||this.socket?.readyState!==WebSocket.OPEN)throw Error("An open voice session is required");
    this.interrupt();this.pendingText=text;this.pendingResponse=true;this.flushResponse();
  }
  flushResponse(){if(!this.pendingResponse||this.responseBusy||this.socket?.readyState!==WebSocket.OPEN)return;this.pendingResponse=false;
    if(this.pendingText!==null&&this.pendingText!==undefined){this.send({type:"conversation.item.create",item:{type:"message",role:"user",content:[{type:"input_text",text:this.pendingText}]}});this.pendingText=null;}
    this.responseBusy=true;this.awaitingResponse=true;this.send({type:"response.create",response:{output_modalities:["text"]}})}
  async resume(){if(this.context)await this.context.resume()}
  clearPlayback(){this.audioDoneResponse=null;for(const source of this.sources){try{source.stop()}catch{}source.disconnect()}this.sources.clear();this.tail=0;this.playbackResponse=null}
  fail(error){this.close();this.onError(error)}
  close(){
    ++this.epoch;this.starting=false;this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;
    this.capture?.disconnect();this.input?.disconnect();this.silent?.disconnect();this.capture=null;this.input=null;this.silent=null;
    this.clearPlayback();const socket=this.socket;this.socket=null;if(socket){socket.onclose=null;socket.onmessage=null;socket.onerror=null;socket.close()}
    if(this.context){void this.context.close().catch(()=>{});this.context=null}this.cancelled.clear();this.activeResponse=null;this.latestResponse=null;this.muted=false;this.responseBusy=false;this.pendingResponse=false;this.pendingText=null;this.cancelling=false;this.awaitingResponse=false;
  }
}
