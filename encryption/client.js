const io = require("socket.io-client");
const readline = require("readline");

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: "> ",
});

let targetUsername = "";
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

function encryptMessage(plaintext, publicKey) {
  try {
    const encrypted = crypto.publicEncrypt(publicKey, Buffer.from(plaintext, 'utf8'));
    return encrypted.toString('base64');
  } catch (e) {
    return null;
  }
}

function decryptMessage(ciphertextBase64, privateKey) {
  try {
    const decrypted = crypto.privateDecrypt(privateKey, Buffer.from(ciphertextBase64, 'base64'));
    return decrypted.toString('utf8');
  } catch (e) {
    return null; 
  }
}

socket.on("connect", () => {
  console.log("Connected to the server");

  rl.question("Enter your username: ", (input) => {
    username = input;
    console.log(`Welcome, ${username} to the chat`);

    socket.emit("registerPublicKey", {
      username,
      publicKey: senderPublicKey,
    });
    rl.prompt();

    rl.on("line", (message) => {
      if (message.trim()) {
        if ((match = message.match(/^!secret (\w+)$/))) {
            targetUsername = match[1];
            console.log(`Now secretly chatting with ${targetUsername}`);
        } else if (message.match(/^!exit$/)) {
            console.log(`No more secretly chatting with ${targetUsername}`);
            targetUsername = "";
        } else { 
            if (targetUsername) {
                const targetPublicKey = users.get(targetUsername);
            
                if (!targetPublicKey) {
                    console.log(`\n[ERROR] Cannot find public key for ${targetUsername}. Falling back to public chat.`);
                    socket.emit("message", { username, message });
                } else {
                    const encryptedMessage = encryptMessage(message, targetPublicKey);
              
                    if (encryptedMessage) {
                        socket.emit("message", { 
                            username, 
                            encrypted: encryptedMessage, 
                            recipient: targetUsername 
                        });
                    } else {
                        console.log("\n[ERROR] Secret message failed to send due to encryption error (possibly too long).");
                    }
                }
            } else {
                socket.emit("message", { username, message });
          }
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
  const { username: senderUsername, message: senderMessage, encrypted, recipient } = data;

  if (senderUsername === username) {
    rl.prompt();
    return;
  }

  if (encrypted) {
    if (recipient === username) {
      const decryptedMessage = decryptMessage(encrypted, senderPrivateKey);
      
      if (decryptedMessage) {
        console.log(`\n[SECRET from ${senderUsername}]: ${decryptedMessage}`);
      } else {
        console.log(`\n[ERROR] Message from ${senderUsername} was encrypted but failed to decrypt.`);
      }
      
    } else {
      const displayCiphertext = encrypted ? encrypted.substring(0, 40) + '...' : '[empty]';
      console.log(`\n${senderUsername}: ${displayCiphertext} (Ciphertext)`);
    }
    
  } else {
    console.log(`\n${senderUsername}: ${senderMessage}`);
  }
});

socket.on("disconnect", () => {
  console.log("Server disconnected, Exiting...");
  rl.close();
  process.exit(0);
});

rl.on("SIGINT", () => {
  console.log("\nExiting...");
  socket.disconnect();
  rl.close();
  process.exit(0);
});