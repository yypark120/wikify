// A few Tesseract workers sharing the scanned pages. One that errors or stops answering is
// terminated, its page is read again, and the rest of the run uses a single worker.

// How long one page, or starting one worker, may take before the worker counts as dead. A page takes
// seconds on a laptop, so this leaves a wide margin for slow machines.
export const OCR_TIMEOUT = 5 * 60 * 1000;

// Rejects after ms. A worker that shows up after that is terminated.
export const within = (promise, ms) => new Promise((resolve, reject) => {
  let late = false;
  const timer = setTimeout(() => { late = true; reject(new Error('Text recognition stopped responding.')); }, ms);
  promise.then((value) => {
    clearTimeout(timer);
    if (!late) resolve(value);
    else if (value && value.terminate) value.terminate().catch(() => {});
  }, (error) => { clearTimeout(timer); reject(error); });
});

// first: a started worker. create(): starts another one like it.
export function createOcrPool(first, create, { size = 1, timeout = OCR_TIMEOUT } = {}) {
  const workers = new Set();
  const idle = [];
  const waiting = [];
  let single = false;
  let failure = null;
  const terminate = (w) => w.terminate().catch(() => {});
  const drop = (w) => { workers.delete(w); return terminate(w); };
  const give = (w) => { if (waiting.length) waiting.shift().resolve(w); else idle.push(w); };
  let abort;
  const stopped = new Promise((_, reject) => { abort = reject; });
  stopped.catch(() => {});
  // ends the run: every page still waiting or being read fails now
  const stop = (error) => {
    failure = failure || error;
    abort(failure);
    waiting.splice(0).forEach((w) => w.reject(failure));
    idle.length = 0;
    return Promise.all([...workers].map(drop));
  };
  const add = (w) => {
    if (failure || (single && workers.size)) return terminate(w);
    workers.add(w);
    return give(w);
  };
  const release = (w) => { if (!workers.has(w)) return; if (single && workers.size > 1) drop(w); else give(w); };
  // a page being retried goes to the front of the line
  const acquire = (retry) => new Promise((resolve, reject) => {
    if (failure) reject(failure);
    else if (idle.length) resolve(idle.pop());
    else waiting[retry ? 'unshift' : 'push']({ resolve, reject });
  });
  const retire = async (w) => {
    single = true;
    await drop(w);
    while (idle.length && workers.size > 1) await drop(idle.pop());
    if (!workers.size && !failure) {
      try { await add(await within(create(), timeout)); } catch (error) { stop(error); }
    }
  };
  add(first);
  // The others join as they become ready. One is tried before the rest: a worker that fails to start
  // can't be stopped (tesseract.js gives no handle for it), so there should be at most one.
  const extra = () => create().then((w) => { add(w); return true; }, (error) => { console.warn('[wikify] extra OCR worker unavailable:', error); return false; });
  if (size > 1) extra().then((ok) => { for (let i = 2; ok && i < size && !failure && !single; i++) extra(); });
  return {
    async recognize(image) {
      for (let attempt = 1; ; attempt++) {
        const worker = await acquire(attempt > 1);
        try {
          const result = await Promise.race([within(worker.recognize(image, {}, { blocks: true }), timeout * attempt), stopped]);
          release(worker);
          return result;
        } catch (error) {
          if (failure) throw failure;
          console.warn('[wikify] OCR worker failed:', error);
          if (attempt === 2) { await stop(error); throw error; }
          await retire(worker);
        }
      }
    },
    async close() { await stop(new Error('OCR stopped.')); },
  };
}
