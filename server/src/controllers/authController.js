import bcrypt from 'bcryptjs';
import { validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

const invalidCredentialsMessage = 'Invalid email or password';

function getValidationMessage(req) {
  const errors = validationResult(req);
  return errors.isEmpty() ? null : errors.array()[0].msg;
}

function serializeUser(user) {
  const userResponse = user.toObject();
  delete userResponse.password;
  return userResponse;
}

function createToken(user) {
  const { JWT_SECRET } = process.env;

  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign({ sub: user._id.toString() }, JWT_SECRET, { expiresIn: '7d' });
}

function isDuplicateEmailError(error) {
  return error?.code === 11000 && error.keyPattern?.email;
}

export async function register(req, res, next) {
  const validationMessage = getValidationMessage(req);
  if (validationMessage) {
    return res.status(400).json({ message: validationMessage });
  }

  try {
    const { name, email, password, timezone } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      ...(timezone ? { timezone } : {})
    });

    return res.status(201).json({
      token: createToken(user),
      user: serializeUser(user)
    });
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return res.status(409).json({ message: 'Email is already registered' });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  const validationMessage = getValidationMessage(req);
  if (validationMessage) {
    return res.status(400).json({ message: validationMessage });
  }

  try {
    const { email, password, timezone } = req.body;
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    const passwordMatches = user && await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      return res.status(401).json({ message: invalidCredentialsMessage });
    }

    if (timezone && timezone !== user.timezone) {
      user.timezone = timezone;
      await user.save();
    }

    return res.status(200).json({
      token: createToken(user),
      user: serializeUser(user)
    });
  } catch (error) {
    return next(error);
  }
}

export function getCurrentUser(req, res) {
  return res.status(200).json({ user: serializeUser(req.user) });
}

export async function updateTimezone(req, res, next) {
  try {
    req.user.timezone = req.body.timezone;
    await req.user.save();
    return res.status(200).json({ user: serializeUser(req.user) });
  } catch (error) {
    return next(error);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    if (Object.hasOwn(req.body, 'timeFormat')) {
      req.user.timeFormat = req.body.timeFormat;
    }
    if (Object.hasOwn(req.body, 'themeMode')) {
      req.user.themeMode = req.body.themeMode;
    }
    await req.user.save();
    return res.status(200).json({ user: serializeUser(req.user) });
  } catch (error) {
    return next(error);
  }
}
