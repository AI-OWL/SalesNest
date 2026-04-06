/**
 * Mic capture worklet — runs off the main thread (replaces deprecated ScriptProcessorNode).
 * Copies input → output (downstream gain=0) and batches float samples to the main thread.
 */
class CaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const bs = options.processorOptions?.bufferSize;
    this.bufferSize = typeof bs === 'number' && bs >= 512 ? Math.min(8192, bs) : 4096;
    this._acc = new Float32Array(this.bufferSize);
    this._n = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];
    if (!input || !output) {
      return true;
    }
    const len = Math.min(input.length, output.length);
    for (let i = 0; i < len; i++) {
      output[i] = input[i];
    }
    for (let i = len; i < output.length; i++) {
      output[i] = 0;
    }

    let offset = 0;
    while (offset < input.length) {
      const need = this.bufferSize - this._n;
      const take = Math.min(need, input.length - offset);
      this._acc.set(input.subarray(offset, offset + take), this._n);
      this._n += take;
      offset += take;
      if (this._n >= this.bufferSize) {
        this.port.postMessage(new Float32Array(this._acc));
        this._acc = new Float32Array(this.bufferSize);
        this._n = 0;
      }
    }
    return true;
  }
}

registerProcessor('salesnest-capture', CaptureProcessor);
