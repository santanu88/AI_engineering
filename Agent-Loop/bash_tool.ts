import { existsSync } from "node:fs";
import { join } from "node:path";
import { OpenRouter } from "@openrouter/sdk";
import type {
  InputsUnion1,
  OpenAIResponsesRefusalContent,
  OpenResponsesResult,
  OutputFunctionCallItem,
  OutputMessageItem,
  OutputReasoningItem,
  ResponseOutputText,
  ResponsesRequestToolFunction,
} from "@openrouter/sdk/models";

/** Repo root (parent of Agent-Loop) — bash commands run here so ls/cat can read project files. */
const REPO_CWD = join(import.meta.dir, "..");

function resolveBash(): string {
  if (process.platform === "win32") {
    const candidates = [
      process.env.BASH_PATH,
      "C:\\Program Files\\Git\\bin\\bash.exe",
      "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
    ];
    for (const candidate of candidates) {
      if (candidate && existsSync(candidate)) return candidate;
    }
  }
  return "bash";
}


require("dotenv").config();
const client = new OpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});

//weather api
// const bashExecute = (command: string) => {

// };

const bashExecute = async (command: string) => {
  console.log("running command " + command);

  const proc = Bun.spawn([resolveBash(), "-c", command], {
    cwd: REPO_CWD,
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  return JSON.stringify({ stdout, stderr, exitCode });
};

//tool function
const tools: ResponsesRequestToolFunction[] = [
  {
    type: "function",
    name: "bash",
    description:
      "Run a bash command in the repository root. Use ls, find, cat, head, or wc to list and read files (e.g. cat Agent-Loop/README.md).",
    parameters: {
      type: "object",
      properties: {
        command: {
          type: "string",
          description: "The bash command to run",
        },
      },
      required: ["command"],
    },
  },
];

const inputs: InputsUnion1[] = [
  {
    content:
      "Explore this repo and explain what it does. Use the bash tool to list and read files (one tool call at a time).",
    role: "user",
  },
];

function convertOutputItemToInput(
  item: OpenResponsesResult["output"][number],
): InputsUnion1 {
  if (isOutputMessageItem(item)) {
    const content = item.content.filter(isKnownMessageContent);
    if (content.length !== item.content.length) {
      throw new Error("Received an unsupported message content type");
    }
    return { ...item, content };
  }

  if (isFunctionCallOrReasoningItem(item)) {
    return item;
  }

  throw new Error(`Received an unexpected output item: ${item.type}`);
}

function isOutputMessageItem(
  item: OpenResponsesResult["output"][number],
): item is OutputMessageItem {
  return item.type === "message";
}

function isKnownMessageContent(
  content: OutputMessageItem["content"][number],
): content is OpenAIResponsesRefusalContent | ResponseOutputText {
  return content.type === "output_text" || content.type === "refusal";
}

function isFunctionCallOrReasoningItem(
  item: OpenResponsesResult["output"][number],
): item is OutputFunctionCallItem | OutputReasoningItem {
  return item.type === "function_call" || item.type === "reasoning";
}

while (1) {
  const stream = await client.responses.send({
    responsesRequest: {
      model: "nvidia/nemotron-3.5-lightning:free",
      input: inputs,
      stream: true,
      tools, /////ascess to the tools
    },
  });

  let response: OpenResponsesResult | undefined;//response starts empty (undefined) because the full result only arrives at the end.
  let printedText = false; //printedText starts as false because nothing has been printed yet.

  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      process.stdout.write(event.delta); //delta is the next small piece of text. It gets printed immediately, and the flag records that you got text. prints as it arrives
      printedText = true;
    } else if (event.type === "response.completed") {
      response = event.response; // the full response, same shape as before
    } else if (
      event.type === "response.failed" ||
      event.type === "response.incomplete" ||
      event.type === "error"
    ) {
      throw new Error(`Stream failed: ${JSON.stringify(event)}`);
    }
  }

  if (printedText) process.stdout.write("\n");
  if (!response) throw new Error("Stream ended without response.completed");

  //the response i get to check any tool call should execute
  const toolcalls = response.output.filter((x) => x.type === "function_call");

  if (toolcalls.length === 0) {
    if (!("output" in response)) {
      throw new Error("Expected a non-streaming response");
    }
    const message = response.output.find((item) => item.type === "message");
    const text = message?.content.find(
      (part) => part.type === "output_text",
    )?.text;
    if (!text) {
      // A completed response can still carry no text. Handle it instead of showing a blank.
      throw new Error(`Empty reply (response ${response.id})`);
    }
    console.log(text);

    break;
  }

  inputs.push(...response.output.map((x) => convertOutputItemToInput(x))); // the output response convert into input format to resend it((so it has the original message and the respone ))

  for (const toolcall of toolcalls) {
    if (toolcall.name != "bash") {
      throw new Error("Tool not Found");
    }

    const parsed = JSON.parse(toolcall.arguments) as { command?: string };
    const command = parsed.command;
    if (!command) {
      throw new Error(`bash tool missing "command" in arguments: ${toolcall.arguments}`);
    }
    const bashResult = await bashExecute(command);
    inputs.push({
      type: "function_call_output",
      callId: toolcall.callId,
      output: bashResult,
    });
  }
}
