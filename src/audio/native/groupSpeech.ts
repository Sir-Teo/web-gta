import {contextSpeech} from './contextSpeech';
import voices from './groupVoices.json';

// Families retain their peds.ide voice. CJ chooses a mood for recruitment
// (127), attack (147–148), disband (149–150), follow (151–158) and wait (159–160).
export const groupSpeech=contextSpeech('group',voices);
export const {models:groupSpeechModels,has:groupSpeechContext,voiceBank:groupVoiceBank,
 pick:groupSpeechSound,index:groupSoundIndex}=groupSpeech;
