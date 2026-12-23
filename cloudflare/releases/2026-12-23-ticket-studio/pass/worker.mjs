// Local candidate only. Package the exact archived production module as an
// ES module, unchanged. Do not deploy or add any database/payment bindings here.
import native from './native.mjs';
import * as ui from './pilot-ui.mjs';
import {createProductionBridge} from './bridge.mjs';
export default createProductionBridge({native,ui});
