const io = require("socket.io-client");

const socket = io("http://localhost:3000");

const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

let registeredUsername = "";
let username = "";
const users = new Map();

const crypto = require('crypto');

const options = {
  modulusLength: 2048, // default is 2048 bits
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem',
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem',
  }
};

const { privateKey: senderPrivateKey, publicKey: senderPublicKey } = crypto.generateKeyPairSync("rsa", options);

function signMessage(message, privateKey) {
  const signer = crypto.createSign('sha256');
  signer.update(message);
  return signer.sign(privateKey, 'base64');
}

function verifySignature(message, publicKey, signature) {
  try {
    const verifier = crypto.createVerify('sha256');
    verifier.update(message);
    return verifier.verify(publicKey, signature, 'base64');
  } catch (error) {
    return false; 
  }
}

socket.on("connect", () => {
  console.log("Connected to the server");
  
  rl.question("Enter your username: ", (input) => {
    username = input;
    registeredUsername = input;
    console.log(`Welcome, ${username} to the chat`);

    socket.emit("registerPublicKey", {
      username,
      publicKey: senderPublicKey,
    });

    rl.prompt();

    rl.on("line", (message) => {
      if (message.trim()) {
        if ((match = message.match(/^!impersonate (\w+)$/))) {
          username = match[1];
          console.log(`Now impersonating as ${username}`);
        } else if (message.match(/^!exit$/)) {
          username = registeredUsername;
          console.log(`Now you are ${username}`);
        } else {
          const signature = signMessage(message, senderPrivateKey);
          socket.emit("message", { username, message, signature });
        }
      }
      rl.prompt();
    });
  });
});

socket.on("init", (keys) => {
  keys.forEach(([user, key]) => users.set(user, key));
  console.log(`\nThere are currently ${users.size} users in the chat`);
  rl.prompt();
});

socket.on("newUser", (data) => {
  const { username, publicKey } = data;
  users.set(username, publicKey);
  console.log(`${username} join the chat`);
  rl.prompt();
});

socket.on("message", (data) => {
  const { username: senderUsername, message: senderMessage, signature: receivedSignature } = data;
  
  if (senderUsername === username && senderUsername === registeredUsername) {
    rl.prompt();
    return;
  }
  
  const senderPublicKey = users.get(senderUsername);

  if (!senderPublicKey) {
    console.log(`\n[UNVERIFIABLE] ${senderUsername}: ${senderMessage} (Public key not found for verification)`);
  } else if (!receivedSignature) {
    console.log(`\n[UNVERIFIABLE] ${senderUsername}: ${senderMessage} (Signature missing from message)`);
  } else {
    const isVerified = verifySignature(senderMessage, senderPublicKey, receivedSignature);

    if (isVerified) {
      console.log(`\n${senderUsername}: ${senderMessage}`);
    } else {
      console.log(`\n (This user is fake) ${senderUsername}: ${senderMessage} `);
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