const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { GraphQLError } = require("graphql");

const User = require("../models/User");
const typeDefs = require("./typeDefs");

function getEnumValuesFromTypeDefs(enumName) {
  const enumDef = typeDefs.definitions.find(
    (def) => def.kind === "EnumTypeDefinition" && def.name.value === enumName
  );
  return enumDef ? enumDef.values.map((val) => val.name.value) : [];
}

const VALID_ROLES = getEnumValuesFromTypeDefs("UserRole");

function createGraphQLError(message, code) {
  return new GraphQLError(message, { extensions: { code } });
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw createGraphQLError(
      "Authentication configuration error: JWT_SECRET is not set.",
      "INTERNAL_SERVER_ERROR"
    );
  }
  return secret;
}

function extractTokenFromContext(context) {
  if (!context || typeof context !== "object") {
    return null;
  }

  const authHeader =
    context.req?.headers?.authorization ||
    context.req?.headers?.Authorization ||
    context.headers?.authorization ||
    context.headers?.Authorization;

  let token = null;

  if (typeof authHeader === "string" && authHeader.trim()) {
    const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
    token = match ? match[1].trim() : null;
  }

  // Fallback only if Authorization header is unavailable
  if (!token && typeof context.token === "string") {
    token = context.token.replace(/^Bearer\s+/i, "").trim();
  }

  return token || null;
}

function verifyJwtToken(token) {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch (error) {
    throw createGraphQLError(
      "Invalid or expired authentication token.",
      "UNAUTHENTICATED"
    );
  }
}

async function requireAuth(context) {
  const token = extractTokenFromContext(context);
  if (!token) {
    throw createGraphQLError(
      "Authentication required. Please provide a valid Bearer token.",
      "UNAUTHENTICATED"
    );
  }

  const decoded = verifyJwtToken(token);
  const tokenUserId = decoded?.userId;
  const tokenRole = decoded?.role;

  if (
    !tokenUserId ||
    !mongoose.Types.ObjectId.isValid(String(tokenUserId)) ||
    !VALID_ROLES.includes(tokenRole)
  ) {
    throw createGraphQLError(
      "Invalid authentication token payload.",
      "UNAUTHENTICATED"
    );
  }

  const user = await User.findById(tokenUserId).populate("createdBy");
  if (!user) {
    throw createGraphQLError(
      "Authenticated user account no longer exists.",
      "UNAUTHENTICATED"
    );
  }

  if (user.status !== "ACTIVE") {
    throw createGraphQLError(
      "Your account has been deactivated. Please contact your administrator.",
      "FORBIDDEN"
    );
  }

  if (user.role !== tokenRole) {
    throw createGraphQLError(
      "Authentication token role is no longer valid. Please log in again.",
      "UNAUTHENTICATED"
    );
  }

  return {
    userId: String(tokenUserId),
    role: tokenRole,
    user,
    decoded,
  };
}

function requireAdmin(authContext) {
  if (!authContext || authContext.role !== "ADMIN") {
    throw createGraphQLError(
      "Access denied. Administrator privileges required.",
      "FORBIDDEN"
    );
  }
}

function signAuthToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
}

module.exports = {
  createGraphQLError,
  getJwtSecret,
  extractTokenFromContext,
  verifyJwtToken,
  requireAuth,
  requireAdmin,
  signAuthToken,
};
