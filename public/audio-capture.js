// Downsample microphone audio from 48 kHz to 24 kHz PCM16 LE in 40 ms frames.
class Capture extends AudioWorkletProcessor {
 constructor() {
  super(); this.out = new ArrayBuffer(1920); this.offset = 0; this.previous = null; this.version = 0;
  this.port.onmessage = event => { this.offset = 0; this.previous = null; this.version = event.data.version; };
 }
 process(inputs) {
  const samples = inputs[0]?.[0]; if (!samples) return true;
  for (const value of samples) {
   if (this.previous === null) { this.previous = value; continue; }
   const sample = Math.max(-1, Math.min(1, (this.previous + value) / 2)); this.previous = null;
   new DataView(this.out).setInt16(this.offset++ * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
   if (this.offset === 960) { this.port.postMessage({ bytes: this.out, version: this.version }, [this.out]); this.out = new ArrayBuffer(1920); this.offset = 0; }
  }
  return true;
 }
}
registerProcessor('skytruong-api-capture', Capture);
