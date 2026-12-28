import {contextSpeech} from './contextSpeech';
import voices from './conversationVoices.json';

// Positive speech IDs in dealer.scm and gf_meeting.scm.
export const conversationSpeech=contextSpeech('conversation',voices);
