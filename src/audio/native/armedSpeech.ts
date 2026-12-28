import {contextSpeech} from './contextSpeech';
import voices from './armedVoices.json';

// Police and gang members use their existing voice. CJ's challenge
// response uses his mood at the time of the request.
export const armedSpeech=contextSpeech('armed',voices);
export const {models:armedSpeechModels,has:armedSpeechContext,voiceBank:armedVoiceBank,
 pick:armedSpeechSound,index:armedSoundIndex}=armedSpeech;
