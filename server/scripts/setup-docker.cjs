const { execSync } = require("child_process");

const images = [
  "python:3.12-slim",
  "node:20-slim",
  "gcc:14",
  "eclipse-temurin:21-jdk"
];

function dockerExists() {
  try {
    execSync("docker --version", { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function imageExists(image) {
  try {
    const result = execSync(`docker images -q ${image}`).toString().trim();
    return result.length > 0;
  } catch {
    return false;
  }
}

function pullImage(image) {
  if (imageExists(image)) {
    console.log(`✅ ${image} already exists`);
    return;
  }

  console.log(`⬇️ Pulling ${image}...`);
  execSync(`docker pull ${image}`, { stdio: "inherit" });
}

function main() {
  if (!dockerExists()) {
    console.warn("⚠️ Docker not installed or not running. Skipping image setup.");
    return;
  }

  console.log("🐳 Setting up Docker images...\n");

  for (const img of images) {
    pullImage(img);
  }

  console.log("\n✅ Docker images ready.");
}

main();