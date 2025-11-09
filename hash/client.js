const io = require("socket.io-client");

const socket = io("http://localhost:3000");

const readline = require("readline");

const crypto = require("crypto");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

let username = "";

socket.on("connect", () => {
  console.log("Connected to the server");
  
  rl.question("Enter your username: ", (input) => {
    username = input;
    console.log(`Welcome, ${username} to the chat`);
    rl.prompt();

    rl.on("line", (message) => {
      if (message.trim()) {
        const hash = crypto.createHash("sha256").update(message).digest("hex");
        socket.emit("message", { username, message, hash });
      }
      rl.prompt()
    });
  });
});

socket.on("message", (data) => {
  const { username: senderUsername, message: senderMessage, hash: receivedHash } = data;

  const calculatedHash = crypto.createHash("sha256").update(senderMessage).digest("hex");

  if (calculatedHash !== receivedHash){
    console.log("the message may have been changed during transmission")
  } else {
    if (senderUsername !== username) {
    console.log(`${senderUsername}: ${senderMessage}`);
  }
  }
  rl.prompt();
});

socket.on("disconnect", () => {
  console.log("Server disconnected, Exiting...");
  rl.close();
  process.exit(0);
});

rl.on("SIGINT", () => {
  console.log("\\nExiting...");
  socket.disconnect();
  rl.close();
  process.exit(0);
});