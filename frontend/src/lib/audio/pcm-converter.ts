/**
 * PCM16 Audio Conversion Utilities
 *
 * Converts browser audio formats to/from PCM16 at 24kHz mono
 * (matches OpenAI Realtime API requirements)
 */

/**
 * Convert Float32 audio data to PCM16 (16-bit signed integer)
 *
 * @param float32Array - Audio data from AudioContext (range: -1.0 to 1.0)
 * @returns Int16Array in PCM16 format
 */
export function float32ToPCM16(float32Array: Float32Array): Int16Array {
  const pcm16 = new Int16Array(float32Array.length);

  for (let i = 0; i < float32Array.length; i++) {
    // Clamp to -1.0 to 1.0 range
    const clamped = Math.max(-1, Math.min(1, float32Array[i]));

    // Convert to 16-bit integer
    pcm16[i] = clamped < 0
      ? clamped * 0x8000  // -32768
      : clamped * 0x7FFF; // 32767
  }

  return pcm16;
}

/**
 * Convert PCM16 to Float32 for Web Audio API playback
 *
 * @param pcm16Array - PCM16 audio data (Int16Array)
 * @returns Float32Array for AudioContext (range: -1.0 to 1.0)
 */
export function pcm16ToFloat32(pcm16Array: Int16Array): Float32Array {
  const float32 = new Float32Array(pcm16Array.length);

  for (let i = 0; i < pcm16Array.length; i++) {
    // Convert 16-bit integer to float
    float32[i] = pcm16Array[i] / (pcm16Array[i] < 0 ? 0x8000 : 0x7FFF);
  }

  return float32;
}

/**
 * Resample audio to target sample rate
 *
 * @param audioBuffer - Source AudioBuffer from getUserMedia
 * @param targetSampleRate - Target sample rate (e.g., 24000 for OpenAI)
 * @returns Resampled Float32Array
 */
export function resampleAudio(
  audioBuffer: AudioBuffer,
  targetSampleRate: number
): Float32Array {
  const sourceSampleRate = audioBuffer.sampleRate;
  const sourceData = audioBuffer.getChannelData(0); // Mono (first channel)

  // If sample rates match, no need to resample
  if (sourceSampleRate === targetSampleRate) {
    return sourceData;
  }

  const sampleRateRatio = sourceSampleRate / targetSampleRate;
  const newLength = Math.round(sourceData.length / sampleRateRatio);
  const resampled = new Float32Array(newLength);

  // Linear interpolation resampling
  for (let i = 0; i < newLength; i++) {
    const sourceIndex = i * sampleRateRatio;
    const index1 = Math.floor(sourceIndex);
    const index2 = Math.min(index1 + 1, sourceData.length - 1);
    const fraction = sourceIndex - index1;

    // Interpolate between samples
    resampled[i] = sourceData[index1] * (1 - fraction) + sourceData[index2] * fraction;
  }

  return resampled;
}

/**
 * Convert stereo to mono by averaging channels
 *
 * @param audioBuffer - AudioBuffer with 2 channels
 * @returns Mono Float32Array
 */
export function stereoToMono(audioBuffer: AudioBuffer): Float32Array {
  const leftChannel = audioBuffer.getChannelData(0);
  const rightChannel = audioBuffer.getChannelData(1);
  const mono = new Float32Array(leftChannel.length);

  for (let i = 0; i < leftChannel.length; i++) {
    mono[i] = (leftChannel[i] + rightChannel[i]) / 2;
  }

  return mono;
}

/**
 * Convert ArrayBuffer to base64 string for WebSocket transmission
 *
 * @param buffer - Audio data as ArrayBuffer
 * @returns Base64 encoded string
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';

  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

/**
 * Convert base64 string to ArrayBuffer for audio playback
 *
 * @param base64 - Base64 encoded audio data
 * @returns ArrayBuffer
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);

  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  return bytes.buffer;
}

/**
 * Convert PCM16 base64 to Float32 samples without creating AudioContext.
 *
 * @param base64 - Base64 encoded PCM16 mono audio
 * @returns Float32Array in range [-1.0, 1.0]
 */
export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const arrayBuffer = base64ToArrayBuffer(base64);
  const pcm16 = new Int16Array(arrayBuffer);
  return pcm16ToFloat32(pcm16);
}

/**
 * Full pipeline: MediaStream audio chunk → PCM16 base64
 *
 * @param audioBlob - Audio blob from MediaRecorder
 * @param targetSampleRate - Target sample rate (default: 24000)
 * @returns Base64 encoded PCM16 audio
 */
export async function audioBlobToPCM16Base64(
  audioBlob: Blob,
  targetSampleRate: number = 24000
): Promise<string> {
  // Decode blob to AudioBuffer
  const arrayBuffer = await audioBlob.arrayBuffer();
  console.log('[PCM Converter] Audio blob size:', audioBlob.size, 'bytes');

  const audioContext = new AudioContext();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

  console.log('[PCM Converter] Decoded audio:', {
    duration: audioBuffer.duration,
    sampleRate: audioBuffer.sampleRate,
    channels: audioBuffer.numberOfChannels,
    length: audioBuffer.length
  });

  // Convert to mono if stereo
  let mono = audioBuffer.numberOfChannels === 2
    ? stereoToMono(audioBuffer)
    : audioBuffer.getChannelData(0);

  // Check if audio has any non-zero samples
  let maxAmplitude = 0;
  for (let i = 0; i < Math.min(mono.length, 1000); i++) {
    maxAmplitude = Math.max(maxAmplitude, Math.abs(mono[i]));
  }
  console.log('[PCM Converter] Max amplitude in first 1000 samples:', maxAmplitude);

  // Resample to target rate
  const resampled = resampleAudio(audioBuffer, targetSampleRate);
  console.log('[PCM Converter] Resampled length:', resampled.length);

  // Convert to PCM16
  const pcm16 = float32ToPCM16(resampled);
  console.log('[PCM Converter] PCM16 length:', pcm16.length, 'bytes:', pcm16.byteLength);

  // Convert to base64
  const base64 = arrayBufferToBase64(pcm16.buffer as ArrayBuffer);
  console.log('[PCM Converter] Base64 length:', base64.length);

  return base64;
}

/**
 * Full pipeline: PCM16 base64 → AudioBuffer for playback
 *
 * @param base64 - Base64 encoded PCM16 audio
 * @param sampleRate - Sample rate (default: 24000)
 * @returns AudioBuffer ready for playback
 */
export async function pcm16Base64ToAudioBuffer(
  base64: string,
  sampleRate: number = 24000
): Promise<AudioBuffer> {
  // Decode base64 to ArrayBuffer
  const arrayBuffer = base64ToArrayBuffer(base64);

  // Convert to Int16Array
  const pcm16 = new Int16Array(arrayBuffer);

  // Convert to Float32
  const float32 = pcm16ToFloat32(pcm16);

  // Create AudioBuffer
  const audioContext = new AudioContext();
  const audioBuffer = audioContext.createBuffer(1, float32.length, sampleRate);
  audioBuffer.copyToChannel(new Float32Array(float32), 0);

  return audioBuffer;
}
