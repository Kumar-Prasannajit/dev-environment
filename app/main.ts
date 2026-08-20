import OpenAI from "openai";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import fs from "fs";
import child_process from "child_process";

async function main() {
  const [, , flag, prompt] = process.argv;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey,
    baseURL,
  });

  const messages: ChatCompletionMessageParam[] = [
    {
      role: "user",
      content: prompt,
    },
  ];

  const tools: ChatCompletionTool[] = [
    {
      type: "function",
      function: {
        name: "Read",
        description: "Read and return the contents of a file",
        parameters: {
          type: "object",
          properties: {
            file_path: {
              type: "string",
              description: "The path to the file to read",
            },
          },
          required: ["file_path"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "Write",
        description: "Write content to a file",
        parameters: {
          type: "object",
          required: ["file_path", "content"],
          properties: {
            file_path: {
              type: "string",
              description: "The path of the file to write to",
            },
            content: {
              type: "string",
              description: "The content to write to the file",
            },
          },
        },
      },
    },
    {
      type: "function",
      function: {
        name: "Bash",
        description: "Execute a shell command",
        parameters: {
          type: "object",
          required: ["command"],
          properties: {
            command: {
              type: "string",
              description: "The command to execute",
            },
          },
        },
      },
    },
  ];

  while (true) {
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages,
      tools,
    });

    const choice = response.choices?.[0];

    if (!choice) {
      throw new Error("no choices in response");
    }

    const assistantMessage = choice.message;

    // Store assistant response
    messages.push(assistantMessage);

    const toolCalls = assistantMessage.tool_calls;

    // No tool calls => final answer
    if (!toolCalls || toolCalls.length === 0) {
      process.stdout.write(assistantMessage.content ?? "");
      return;
    }

    // Execute every tool call
    for (const toolCall of toolCalls) {
      if (toolCall.type !== "function") {
        continue;
      }

      const functionName = toolCall.function.name;
      const args = JSON.parse(toolCall.function.arguments);

      let result = "";

      if (functionName === "Read") {
        result = fs.readFileSync(args.file_path, "utf8");
      } else if (functionName === "Write") {
        //if file does not exist, create it else overwrite it
        if (!fs.existsSync(args.file_path)) {
          fs.writeFileSync(args.file_path, "");
        }
        fs.writeFileSync(args.file_path, args.content);
        result = "File written successfully";
      } else if (functionName === "Bash") {
        result = child_process.execSync(JSON.stringify(args.command), { encoding: "utf8" });
      } else {
        throw new Error(`Unknown tool: ${functionName}`);
      }

      // Add tool result to conversation
      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: result,
      });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
