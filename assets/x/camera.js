/* The camera for Voice Mode. The video stays on the device; one still picture is taken each time the person finishes speaking. */
export function frameSize(width, height, max = 1024) {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

export function createCamera(video, win = window) {
  let stream = null, facing = 'environment', run = 0;
  const release = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; };
  const stop = () => { run++; release(); };
  async function start() {
    const media = win.navigator.mediaDevices;
    if (!media?.getUserMedia) throw new Error('This browser cannot open the camera.');
    const mine = ++run;
    release();
    let got;
    try {
      got = await media.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    } catch (e) {
      throw new Error(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings and try again.' : 'The camera could not be opened.');
    }
    if (mine !== run) { got.getTracks().forEach(t => t.stop()); return false; } // closed while the browser was asking
    stream = got; video.srcObject = got; video.dataset.facing = facing;
    await video.play().catch(() => {});
    return true;
  }
  return {
    start, stop,
    flip() { facing = facing === 'environment' ? 'user' : 'environment'; return start(); },
    get on() { return !!stream; },
    snapshot() {
      if (!stream || !video.videoWidth) return null;
      const { width, height } = frameSize(video.videoWidth, video.videoHeight);
      const c = video.ownerDocument.createElement('canvas'); c.width = width; c.height = height;
      c.getContext('2d').drawImage(video, 0, 0, width, height);
      return c.toDataURL('image/jpeg', 0.72);
    }
  };
}
