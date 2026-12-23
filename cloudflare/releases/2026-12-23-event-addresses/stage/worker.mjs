import {maintain} from './operations.mjs';
// Candidate entrypoint for the EXISTING isolated test Worker only.
// Never deploy with a production database or production key. Private named
// entrypoint is reachable only by a configured Worker service binding.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {createStageRouter} from './stage-router.mjs';
const stage=createStageRouter();
export default {async scheduled(event,e,ctx){await maintain(e,stage)},fetch(r,e,ctx){return stage.route(r,e,ctx)}};
export class Pilot extends WorkerEntrypoint {
  fetch(request){return stage.fetchInternal(request,this.env)}
}

export class PilotGuestPass extends WorkerEntrypoint {
  fetch(request){return stage.nativeGuest(request,this.env,this.ctx)}
}

// Marketing Worker binds THIS read-only entrypoint, never Pilot.
export class PublicRehearsal extends WorkerEntrypoint {
  fetch(request){return stage.readPublicPreview(request,this.env)}
}
