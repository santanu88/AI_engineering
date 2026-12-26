/* require("dotenv").config();

const API_KEY = process.env.GEMINI_API_KEY;

const response = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${API_KEY}`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: "What is AI?" }],
        },
      ],
    }),
  },
);

const data = await response.text();
console.log(data); */

/*figure out tools  
 get weather tool
 bash tool
 agent loop*/

//sdk

/* import { GoogleGenAI } from "@google/genai";

const client = new GoogleGenAI();

const interaction = await client.interactions.create({
  model: "gemini-3.5-flash",
  input: "Tell me a short story about a time-traveling lighthouse.",
});

console.log(interaction.output_text); */

// using open router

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

require("dotenv").config();
const client = new OpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});

//weather api
const weatherExecute = (city: string) => {
  return 30;
};

//tool function 
const tools: ResponsesRequestToolFunction[] = [
  {
    type: "function",
    name: "get_weather",
    description: "gets the weather give a city",
    parameters: {
      type: "object",
      properties: {
        city: {
          type: "string",
          description: "the city whose weather we want",
        },
      },
      required: ["city"],
    },
  },
];

const inputs: InputsUnion1[] = [
  {
    content: "what is the weather in cuttack and bhuvaneshwar, make one tool call at a time, do not do paralell toolcalls",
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

const response = await client.responses.send({
  responsesRequest: {
    model: "nvidia/nemotron-3.5-lightning:free",
    input: inputs,
    stream: false,
    tools,       /////ascess to the tools
  },
});


//the response i get to check any tool call should execute
const toolcalls = response.output.filter((x) => x.type === "function_call");

if (toolcalls.length === 0) {
  throw new Error("weather tool was not called");
}

inputs.push(...response.output.map((x) => convertOutputItemToInput(x))); // the output response convert into input format to resend it((so it has the original message and the respone ))

for (const toolcall of toolcalls) {
  if (toolcall.name != "get_weather") {
    throw new Error("Tool not Found");
  }

  const city = JSON.parse(toolcall.arguments).city;
  const weather = weatherExecute(city);
  inputs.push({
    type: "function_call_output",
    callId: toolcall.callId,
    output: weather.toString(),
  });
}

//resend the the message to llm
const response_2 = await client.responses.send({
  responsesRequest: {
    model: "nvidia/nemotron-3.5-lightning:free",
    input: inputs,
    stream: false,
    tools,
  },
});

if (!("output" in response_2)) {
  throw new Error("Expected a non-streaming response");
}
const message = response_2.output.find((item) => item.type === "message");
const text = message?.content.find((part) => part.type === "output_text")?.text;
if (!text) {
  // A completed response can still carry no text. Handle it instead of showing a blank.
  throw new Error(`Empty reply (response ${response_2.id})`);
}
console.log(text);
