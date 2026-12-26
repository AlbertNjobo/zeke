import { disableTool } from "eve/tools";

// Purchases and supplier files live in the app, not the sandbox. With this tool, models hunt for files that are not there.
export default disableTool();
