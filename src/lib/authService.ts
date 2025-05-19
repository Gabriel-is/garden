
"use client";

import { z } from 'zod';
import crypto from 'crypto';

// Base32 characters for TOTP secret generation (subset for readability, no 0, 1, 8, 9)
const BASE32_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ234567';

export interface DeviceContext {
  ipAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  userAgent: string;
  browserName: string;
  browserVersion: string;
  dateTimeUTC: string;
  userEmail: string;
}

export interface AnsweredQuestion {
    question: string;
    answer: string;
    timestamp: number;
}

const SeedSchema = z.object({
  id: z.string(),
  aiGeneratedName: z.string(),
  aiGeneratedColor: z.string(),
  aiGeneratedImageURI: z.string().url().nullable().optional().default(null),
  displayCharacter: z.string().nullable().optional().default(null),
  salt: z.string(),
  createdAt: z.number(),
  isVaulted: z.boolean().default(false),
  debug_seedComponents: z.object({
    deviceInfo: z.custom<DeviceContext>(),
    questionsAndAnswers: z.array(z.custom<AnsweredQuestion>()),
    rawConcatenatedStringToHash: z.string(),
  }).optional(),
});
export type Seed = z.infer<typeof SeedSchema>;


const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  profilePictureUrl: z.string().url().nullable().optional().default(null),
  seeds: z.array(SeedSchema).default([]),
  hashedPassword: z.string(),
  twoFactorSecret: z.string().optional(),
  isTwoFactorEnabled: z.boolean().optional().default(false),
  vaultPasswordHash: z.string().nullable().optional().default(null),
  isEmailVerified: z.boolean().optional().default(false),
  emailVerificationToken: z.string().nullable().optional().default(null),
  emailVerificationTokenExpires: z.number().nullable().optional().default(null),
  recoveryEmail: z.string().email().nullable().optional().default(null),
  isRecoveryEmailVerified: z.boolean().optional().default(false),
  recoveryEmailVerificationToken: z.string().nullable().optional().default(null),
  recoveryEmailVerificationTokenExpires: z.number().nullable().optional().default(null),
  isArchived: z.boolean().optional().default(false),
  passwordResetToken: z.string().nullable().optional().default(null),
  passwordResetTokenExpires: z.number().nullable().optional().default(null),
});

type User = z.infer<typeof UserSchema>;
export type StoredUser = Omit<User, 'hashedPassword'>;

export interface SignupData {
  email: string;
  password: string;
  name?: string; // Made optional, will derive if not provided
  aiGeneratedSeedName?: string; // Made optional for simplified signup
}

const USER_STORAGE_KEY = 'walledGarden.user';
const ALL_USERS_STORAGE_KEY = 'walledGarden.allUsers';
const PENDING_2FA_USER_KEY = 'walledGarden.pending2FAUser';
const VAULT_SESSION_STATUS_KEY_PREFIX = 'walledGarden.vaultSession.';


const getLocalStorageItem = <T>(key: string): T | null => {
  if (typeof window === 'undefined') return null;
  const item = localStorage.getItem(key);
  try {
    return item ? JSON.parse(item) : null;
  } catch (e) {
    console.error("Failed to parse localStorage item:", key, e);
    return null;
  }
};

const setLocalStorageItem = <T>(key: string, value: T): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error("Failed to set localStorage item:", key, e);
  }
};

const removeLocalStorageItem = (key: string): void => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(key);
};

const hashPassword = (password: string): string => {
  return crypto.createHash('sha256').update(password).digest('hex');
};

const generateMockTOTPSecret = (): string => {
  let secret = '';
  for (let i = 0; i < 16; i++) {
    secret += BASE32_CHARS.charAt(Math.floor(Math.random() * BASE32_CHARS.length));
  }
  return secret;
};


const generateComplexSaltFromComponents = (
    userCoreIdentifier: string, 
    deviceContext: DeviceContext,
    questionsAndAnswers?: AnsweredQuestion[], // Now optional
): { salt: string, rawConcatenatedString: string } => {
    const saltCreationRandomness = window.crypto?.randomUUID ? window.crypto.randomUUID() : crypto.randomBytes(16).toString('hex');

    let userSaltSourceElements: string[] = [
      userCoreIdentifier,
      deviceContext.dateTimeUTC,
      deviceContext.userAgent,
      deviceContext.browserName,
      deviceContext.browserVersion,
      deviceContext.ipAddress || 'unknown_ip',
      (deviceContext.latitude !== null ? deviceContext.latitude.toString() : 'unknown_lat'),
      (deviceContext.longitude !== null ? deviceContext.longitude.toString() : 'unknown_lon'),
      (deviceContext.accuracy !== null ? deviceContext.accuracy.toString() : 'unknown_acc'),
      saltCreationRandomness,
    ];

    if (questionsAndAnswers && questionsAndAnswers.length > 0) {
        questionsAndAnswers.forEach(item => {
            userSaltSourceElements.push(item.question);
            userSaltSourceElements.push(item.answer);
            userSaltSourceElements.push(item.timestamp.toString());
        });
    }

    const rawConcatenatedString = userSaltSourceElements.join('||');
    const salt = crypto.createHash('sha512').update(rawConcatenatedString).digest('hex');
    return { salt, rawConcatenatedString };
};


export const authService = {
  _generateAndSetEmailVerificationToken(user: User): string {
    const token = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = token;
    user.emailVerificationTokenExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    return token;
  },

  _generateAndSetRecoveryEmailVerificationToken(user: User): string {
    const token = crypto.randomBytes(32).toString('hex');
    user.recoveryEmailVerificationToken = token;
    user.recoveryEmailVerificationTokenExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    return token;
  },
  
  _generateAndSetPasswordResetToken(user: User): string {
    const token = crypto.randomBytes(32).toString('hex');
    user.passwordResetToken = token;
    user.passwordResetTokenExpires = Date.now() + 1 * 60 * 60 * 1000; // 1 hour
    return token;
  },

  signup: async (data: SignupData): Promise<{ success: boolean; message: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    if (allUsers.find(u => u.email === data.email)) {
      return { success: false, message: 'User already exists with this email.' };
    }

    const userId = window.crypto?.randomUUID ? window.crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
    
    let userName = data.name || data.email.split('@')[0] || "User";
    userName = userName.charAt(0).toUpperCase() + userName.slice(1);

    const hashedPassword = hashPassword(data.password);

    const newUser: User = {
      id: userId,
      name: userName,
      email: data.email,
      profilePictureUrl: null,
      seeds: [], 
      hashedPassword,
      isTwoFactorEnabled: false,
      twoFactorSecret: undefined,
      vaultPasswordHash: null,
      isEmailVerified: false,
      emailVerificationToken: null,
      emailVerificationTokenExpires: null,
      recoveryEmail: null,
      isRecoveryEmailVerified: false,
      recoveryEmailVerificationToken: null,
      recoveryEmailVerificationTokenExpires: null,
      isArchived: false,
      passwordResetToken: null,
      passwordResetTokenExpires: null,
    };
    
    const verificationToken = authService._generateAndSetEmailVerificationToken(newUser);
    console.log(`Simulated: Verification email sent to ${newUser.email}. Token: ${verificationToken}. Link: /verify-email?token=${verificationToken}`);
    
    allUsers.push(newUser);
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    return { success: true, message: `Account created for ${data.email}. Please verify your email (check console for link/token) and then login. You can create your first seed from the dashboard.` };
  },

  sendVerificationEmail: async (userId: string): Promise<{ success: boolean; message: string; verificationToken?: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    const user = allUsers[userIndex];

    if (user.isArchived) {
        return { success: false, message: "Archived accounts cannot request email verification." };
    }
    if (user.isEmailVerified) {
        return { success: false, message: "Email is already verified." };
    }

    const token = authService._generateAndSetEmailVerificationToken(user);
    allUsers[userIndex] = user; 
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const currentUserSession = authService.getCurrentUser();
    if (currentUserSession && currentUserSession.id === userId) {
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    
    console.log(`Simulated: Re-sent verification email to ${user.email}. Token: ${token}. Link: /verify-email?token=${token}`);
    return { success: true, message: "Verification email sent (check console for link/token).", verificationToken: token };
  },

  verifyEmail: async (token: string): Promise<{ success: boolean; message: string }> => {
    if (!token) {
        return { success: false, message: "No verification token provided." };
    }
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.emailVerificationToken === token);

    if (userIndex === -1) {
      return { success: false, message: "Invalid verification token." };
    }

    const user = allUsers[userIndex];

    if (user.isArchived) {
        return { success: false, message: "Archived accounts cannot be verified." };
    }
    if (!user.emailVerificationTokenExpires || user.emailVerificationTokenExpires < Date.now()) {
      user.emailVerificationToken = null;
      user.emailVerificationTokenExpires = null;
      allUsers[userIndex] = user;
      setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
      return { success: false, message: "Verification token has expired. Please request a new one." };
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationTokenExpires = null;
    allUsers[userIndex] = user; 
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const currentUserSession = authService.getCurrentUser();
    if (currentUserSession && currentUserSession.id === user.id) {
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }

    return { success: true, message: "Email verified successfully." };
  },

  sendRecoveryVerificationEmail: async (userId: string): Promise<{ success: boolean; message: string; verificationToken?: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    const user = allUsers[userIndex];

    if (user.isArchived) {
        return { success: false, message: "Archived accounts cannot request recovery email verification." };
    }
    if (!user.recoveryEmail) {
        return { success: false, message: "No recovery email set for this account." };
    }
    if (user.isRecoveryEmailVerified) {
        return { success: false, message: "Recovery email is already verified." };
    }

    const token = authService._generateAndSetRecoveryEmailVerificationToken(user);
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const currentUserSession = authService.getCurrentUser();
    if (currentUserSession && currentUserSession.id === userId) {
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    
    console.log(`Simulated: Sent recovery verification email to ${user.recoveryEmail}. Token: ${token}. Link: /verify-recovery-email?token=${token}`);
    return { success: true, message: "Recovery verification email sent (check console for link/token).", verificationToken: token };
  },

  verifyRecoveryEmail: async (token: string): Promise<{ success: boolean; message: string }> => {
    if (!token) {
        return { success: false, message: "No recovery verification token provided." };
    }
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.recoveryEmailVerificationToken === token);

    if (userIndex === -1) {
      return { success: false, message: "Invalid recovery verification token." };
    }

    const user = allUsers[userIndex];
    if (user.isArchived) {
        return { success: false, message: "Archived accounts cannot verify recovery email." };
    }

    if (!user.recoveryEmailVerificationTokenExpires || user.recoveryEmailVerificationTokenExpires < Date.now()) {
      user.recoveryEmailVerificationToken = null;
      user.recoveryEmailVerificationTokenExpires = null;
      allUsers[userIndex] = user;
      setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
      return { success: false, message: "Recovery verification token has expired. Please request a new one." };
    }

    user.isRecoveryEmailVerified = true;
    user.recoveryEmailVerificationToken = null;
    user.recoveryEmailVerificationTokenExpires = null;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const currentUserSession = authService.getCurrentUser();
    if (currentUserSession && currentUserSession.id === user.id) {
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }

    return { success: true, message: "Recovery email verified successfully." };
  },

  requestPasswordReset: async (emailToSearch: string): Promise<{ success: boolean; message: string }> => {
    const genericMessage = "If an account is associated with this email address and it's verified, a password reset link has been sent (check console).";
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    let userFoundAndTokenSent = false;

    for (let i = 0; i < allUsers.length; i++) {
        const user = allUsers[i];
        if (user.isArchived) continue;

        let emailMatched = false;
        if (user.email === emailToSearch && user.isEmailVerified) {
            emailMatched = true;
        } else if (user.recoveryEmail === emailToSearch && user.isRecoveryEmailVerified) {
            emailMatched = true;
        }

        if (emailMatched) {
            const token = authService._generateAndSetPasswordResetToken(user);
            allUsers[i] = user; // User object has been modified by the token function
            userFoundAndTokenSent = true;
            console.log(`Simulated: Password reset link sent for user associated with ${emailToSearch} (matched on primary/recovery). Token: ${token}. Link: /reset-password?token=${token}`);
            break; // Assuming one email can only be primary/recovery for one active account
        }
    }

    if (userFoundAndTokenSent) {
        setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
    }

    return { success: true, message: genericMessage };
  },

  validatePasswordResetToken: async (token: string): Promise<{ success: boolean; message?: string; userEmail?: string }> => {
    if (!token) {
      return { success: false, message: "No reset token provided." };
    }
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const user = allUsers.find(u => u.passwordResetToken === token);

    if (!user) {
      return { success: false, message: "Invalid password reset token." };
    }
    if (user.isArchived) {
      return { success: false, message: "Account is archived." };
    }
    if (!user.passwordResetTokenExpires || user.passwordResetTokenExpires < Date.now()) {
      return { success: false, message: "Password reset token has expired." };
    }

    return { success: true, userEmail: user.email };
  },

  resetPassword: async (token: string, newPassword: string): Promise<{ success: boolean; message: string }> => {
    if (!token) {
      return { success: false, message: "No reset token provided." };
    }
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.passwordResetToken === token);

    if (userIndex === -1) {
      return { success: false, message: "Invalid or expired password reset token." };
    }
    
    const user = allUsers[userIndex];
    if (user.isArchived) {
      return { success: false, message: "Account is archived." };
    }
    if (!user.passwordResetTokenExpires || user.passwordResetTokenExpires < Date.now()) {
      user.passwordResetToken = null;
      user.passwordResetTokenExpires = null;
      allUsers[userIndex] = user;
      setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
      return { success: false, message: "Password reset token has expired." };
    }

    user.hashedPassword = hashPassword(newPassword);
    user.passwordResetToken = null;
    user.passwordResetTokenExpires = null;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    // Log out any currently logged-in user to force re-login with new password
    const currentUser = authService.getCurrentUser();
    if (currentUser && currentUser.id === user.id) {
        authService.logout();
    }


    return { success: true, message: "Password has been reset successfully. Please log in." };
  },
  
  changePassword: async (userId: string, currentPasswordGuess: string, newPassword: string): Promise<{ success: boolean; message: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    const user = allUsers[userIndex];

    if (user.isArchived) {
      return { success: false, message: "Cannot change password for an archived account." };
    }

    const hashedCurrentPasswordGuess = hashPassword(currentPasswordGuess);
    if (user.hashedPassword !== hashedCurrentPasswordGuess) {
      return { success: false, message: "Incorrect current password." };
    }

    if (currentPasswordGuess === newPassword) {
      return { success: false, message: "New password cannot be the same as the current password." };
    }
    
    user.hashedPassword = hashPassword(newPassword);
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
    
    // Invalidate current session to force re-login for security
    authService.logout();
    
    return { success: true, message: "Password changed successfully. Please log in again." };
  },

  login: async (email: string, password: string): Promise<{ success: boolean; message: string; user?: StoredUser; twoFactorRequired?: boolean }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const user = allUsers.find(u => u.email === email);

    if (!user) {
      return { success: false, message: 'Invalid email or password.' };
    }

    if (user.isArchived) {
      return { success: false, message: 'This account has been archived and cannot be accessed.' };
    }

    const hashedPasswordInput = hashPassword(password);
    if (user.hashedPassword !== hashedPasswordInput) {
      return { success: false, message: 'Invalid email or password.' };
    }

    const { hashedPassword: _, ...userToStore } = user;

    if (user.isTwoFactorEnabled) {
      setLocalStorageItem(PENDING_2FA_USER_KEY, userToStore);
      return { success: true, message: 'Password verified. Please enter your 2FA code.', twoFactorRequired: true, user: userToStore };
    }

    setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    return { success: true, message: 'Login successful.', user: userToStore };
  },

  verifyTwoFactorToken: async (userId: string, token: string): Promise<{ success: boolean; message: string; user?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const user = allUsers.find(u => u.id === userId);
    const pendingUser = getLocalStorageItem<StoredUser>(PENDING_2FA_USER_KEY);

    if (!user || !pendingUser || pendingUser.id !== userId) {
      return { success: false, message: 'User not found or 2FA process mismatch.' };
    }
    
    if (user.isArchived) {
      return { success: false, message: 'This account has been archived and cannot be accessed.' };
    }

    // Mock verification: "123456" is always correct for this prototype
    if (token === "123456") { 
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
      removeLocalStorageItem(PENDING_2FA_USER_KEY);
      return { success: true, message: '2FA verified. Login successful.', user: userToStore };
    } else {
      return { success: false, message: 'Invalid 2FA token.' };
    }
  },

  initiateTwoFactorSetup: async (userId: string): Promise<{ success: boolean; secret?: string; message?: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    
    const user = allUsers[userIndex];
    if (user.isArchived) {
      return { success: false, message: 'Archived accounts cannot modify 2FA settings.' };
    }

    const secret = generateMockTOTPSecret();
    user.twoFactorSecret = secret; 
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const currentUserSession = authService.getCurrentUser();
    if (currentUserSession && currentUserSession.id === userId) {
      const { hashedPassword: _, ...userToStore } = user;
      setLocalStorageItem(USER_STORAGE_KEY, userToStore ); 
    }

    return { success: true, secret };
  },

  confirmTwoFactorSetup: async (userId: string, token: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1 || !allUsers[userIndex].twoFactorSecret) {
      return { success: false, message: "User not found or 2FA not initiated properly." };
    }
    
    const user = allUsers[userIndex];
    if (user.isArchived) {
      return { success: false, message: 'Archived accounts cannot modify 2FA settings.' };
    }

    // Mock verification: "123456" is always correct for this prototype
    if (token === "123456") { 
      user.isTwoFactorEnabled = true; 
      allUsers[userIndex] = user;
      setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

      const { hashedPassword: _, ...userToStore } = user;
      if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, userToStore);
      }
      return { success: true, message: "2FA enabled successfully!", updatedUser: userToStore };
    } else {
      // If token is invalid, clear the pending secret as it's likely compromised or a new one should be generated
      user.twoFactorSecret = undefined; 
      allUsers[userIndex] = user;
      setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
       const { hashedPassword: _, ...userToStore } = user;
        if (authService.getCurrentUser()?.id === userId) {
          setLocalStorageItem(USER_STORAGE_KEY, userToStore);
        }
      return { success: false, message: "Invalid token. 2FA setup failed. Please try again." };
    }
  },
  
  disableTwoFactor: async (userId: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    
    const user = allUsers[userIndex];
    if (user.isArchived) {
      return { success: false, message: 'Archived accounts cannot modify 2FA settings.' };
    }

    user.isTwoFactorEnabled = false;
    user.twoFactorSecret = undefined;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    return { success: true, message: "2FA disabled successfully.", updatedUser: userToStore };
  },

  addSeed: async (
    userId: string,
    deviceContext: DeviceContext,
    answeredQuestions: AnsweredQuestion[],
    aiGeneratedName: string,
    aiGeneratedColor: string,
    aiGeneratedEmoji: string
  ): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }
    
    const user = allUsers[userIndex];
    if (user.isArchived) {
      return { success: false, message: 'Archived accounts cannot add new seeds.' };
    }

    const { salt: newSalt, rawConcatenatedString } = generateComplexSaltFromComponents(
      user.email, 
      deviceContext,
      answeredQuestions
    );

    const newSeed: Seed = {
      id: window.crypto?.randomUUID ? window.crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
      aiGeneratedName,
      aiGeneratedColor,
      aiGeneratedImageURI: null, // Explicitly null as emoji is primary
      displayCharacter: aiGeneratedEmoji,
      salt: newSalt,
      createdAt: Date.now(),
      isVaulted: false,
      debug_seedComponents: {
        deviceInfo: deviceContext,
        questionsAndAnswers: answeredQuestions,
        rawConcatenatedStringToHash: rawConcatenatedString,
      }
    };

    user.seeds.push(newSeed);
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...updatedUserToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, updatedUserToStore);
    }
    return { success: true, message: "New seed added successfully.", updatedUser: updatedUserToStore };
  },

  updateSeedDisplayCharacter: async (userId: string, seedId: string, displayCharacter: string | null): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);
    if (userIndex === -1) return { success: false, message: "User not found." };

    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: "Archived accounts cannot modify seeds." };

    const seedIndex = user.seeds.findIndex(s => s.id === seedId);
    if (seedIndex === -1) return { success: false, message: "Seed not found." };

    user.seeds[seedIndex].displayCharacter = displayCharacter;
    if (displayCharacter !== null) { // If a new emoji is set
        user.seeds[seedIndex].aiGeneratedImageURI = null;
    }
    // If displayCharacter is null (cleared), aiGeneratedImageURI is NOT touched, allowing original AI image to show.

    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
    
    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    return { success: true, message: "Seed display character updated.", updatedUser: userToStore };
  },

  vaultSeed: async (userId: string, seedId: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) return { success: false, message: "User not found." };
    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify seeds.' };
    
    const seedIndex = user.seeds.findIndex(s => s.id === seedId);
    if (seedIndex === -1) return { success: false, message: "Seed not found." };

    user.seeds[seedIndex].isVaulted = true;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...updatedUserToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, updatedUserToStore);
    }
    return { success: true, message: "Seed vaulted.", updatedUser: updatedUserToStore };
  },

  unvaultSeed: async (userId: string, seedId: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) return { success: false, message: "User not found." };
    const user = allUsers[userIndex];
     if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify seeds.' };

    const seedIndex = user.seeds.findIndex(s => s.id === seedId);
    if (seedIndex === -1) return { success: false, message: "Seed not found." };

    user.seeds[seedIndex].isVaulted = false;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...updatedUserToStore } = user;
     if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, updatedUserToStore);
    }
    return { success: true, message: "Seed unvaulted.", updatedUser: updatedUserToStore };
  },

  deleteSeed: async (userId: string, seedId: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) return { success: false, message: "User not found." };
    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify seeds.' };

    const initialSeedCount = user.seeds.length;
    user.seeds = user.seeds.filter(s => s.id !== seedId);

    if (user.seeds.length === initialSeedCount) return { success: false, message: "Seed not found for deletion." };

    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...updatedUserToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, updatedUserToStore);
    }
    return { success: true, message: "Seed deleted.", updatedUser: updatedUserToStore };
  },

  archiveAccount: async (userId: string): Promise<{ success: boolean; message: string }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      authService.logout(); 
      return { success: false, message: "User not found." };
    }

    const user = allUsers[userIndex];
    if (!user.isTwoFactorEnabled) {
      return { success: false, message: "Account deletion requires 2FA to be enabled." };
    }

    user.isArchived = true;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);
    authService.logout(); 

    return { success: true, message: "Account has been archived and you have been logged out." };
  },

  setVaultPassword: async (userId: string, newPassword: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);
    if (userIndex === -1) return { success: false, message: "User not found." };
    
    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify vault settings.' };

    user.vaultPasswordHash = hashPassword(newPassword);
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    return { success: true, message: "Vault password set successfully.", updatedUser: userToStore };
  },

  verifyVaultPassword: async (userId: string, passwordGuess: string): Promise<boolean> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const user = allUsers.find(u => u.id === userId);
    if (!user || !user.vaultPasswordHash || user.isArchived) return false; 
    return hashPassword(passwordGuess) === user.vaultPasswordHash;
  },

  changeVaultPassword: async (userId: string, oldPasswordGuess: string, newPassword: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);
    if (userIndex === -1) return { success: false, message: "User not found." };

    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify vault settings.' };

    if (!user.vaultPasswordHash || hashPassword(oldPasswordGuess) !== user.vaultPasswordHash) {
      return { success: false, message: "Incorrect current vault password." };
    }

    user.vaultPasswordHash = hashPassword(newPassword);
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    return { success: true, message: "Vault password changed successfully.", updatedUser: userToStore };
  },

  removeVaultPassword: async (userId: string, passwordGuess: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);
    if (userIndex === -1) return { success: false, message: "User not found." };

    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify vault settings.' };

    if (!user.vaultPasswordHash || hashPassword(passwordGuess) !== user.vaultPasswordHash) {
      return { success: false, message: "Incorrect vault password." };
    }

    user.vaultPasswordHash = null;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    return { success: true, message: "Vault password removed.", updatedUser: userToStore };
  },

  resetVaultPassword: async (userId: string): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);
    if (userIndex === -1) return { success: false, message: "User not found." };

    const user = allUsers[userIndex];
    if (user.isArchived) return { success: false, message: 'Archived accounts cannot modify vault settings.' };
    if (!user.isTwoFactorEnabled) {
      return { success: false, message: "2FA must be enabled on your account to reset the vault password." };
    }

    user.vaultPasswordHash = null;
    allUsers[userIndex] = user;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = user;
    if (authService.getCurrentUser()?.id === userId) {
        setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }
    // When vault password is reset, the session should be considered locked for password-based access
    authService.setVaultSessionUnlocked(false);
    return { success: true, message: "Vault password has been reset (removed). You can now set a new one.", updatedUser: userToStore };
  },
  
  updateUserProfile: async (
    userId: string,
    updates: { name?: string; email?: string; profilePictureUrl?: string | null, recoveryEmail?: string | null}
  ): Promise<{ success: boolean; message: string; updatedUser?: StoredUser }> => {
    const allUsers = getLocalStorageItem<User[]>(ALL_USERS_STORAGE_KEY) || [];
    const userIndex = allUsers.findIndex(u => u.id === userId);

    if (userIndex === -1) {
      return { success: false, message: "User not found." };
    }

    const userToUpdate = allUsers[userIndex];
    if (userToUpdate.isArchived) {
      return { success: false, message: 'Archived accounts cannot be modified.' };
    }

    if (updates.email && updates.email !== userToUpdate.email) {
      if (allUsers.some(u => u.email === updates.email && u.id !== userId)) {
        return { success: false, message: "This email address is already in use." };
      }
      userToUpdate.email = updates.email;
      userToUpdate.isEmailVerified = false; // Mark new primary email as unverified
      const newToken = authService._generateAndSetEmailVerificationToken(userToUpdate);
      console.log(`Email changed. New verification link for ${userToUpdate.email}: /verify-email?token=${newToken}`);
    }

    if (updates.recoveryEmail !== undefined) { // Check if recoveryEmail is part of updates
      if (updates.recoveryEmail && updates.recoveryEmail !== userToUpdate.recoveryEmail) { // If new and different
         userToUpdate.recoveryEmail = updates.recoveryEmail;
         userToUpdate.isRecoveryEmailVerified = false; // Mark new recovery email as unverified
         const recoveryToken = authService._generateAndSetRecoveryEmailVerificationToken(userToUpdate);
         console.log(`Recovery email changed. New verification link for ${userToUpdate.recoveryEmail}: /verify-recovery-email?token=${recoveryToken}`);
      } else if (updates.recoveryEmail === null || updates.recoveryEmail === '') { // If explicitly cleared
        userToUpdate.recoveryEmail = null;
        userToUpdate.isRecoveryEmailVerified = false;
        userToUpdate.recoveryEmailVerificationToken = null;
        userToUpdate.recoveryEmailVerificationTokenExpires = null;
      }
    }


    if (updates.name !== undefined) userToUpdate.name = updates.name;
    if (updates.profilePictureUrl !== undefined) userToUpdate.profilePictureUrl = updates.profilePictureUrl;

    allUsers[userIndex] = userToUpdate;
    setLocalStorageItem(ALL_USERS_STORAGE_KEY, allUsers);

    const { hashedPassword: _, ...userToStore } = userToUpdate;
    if (authService.getCurrentUser()?.id === userId) {
      setLocalStorageItem(USER_STORAGE_KEY, userToStore);
    }

    return { success: true, message: "Profile updated successfully.", updatedUser: userToStore };
  },

  setVaultSessionUnlocked(isUnlocked: boolean): void {
    const currentUser = authService.getCurrentUser(); 
    if (typeof window !== 'undefined' && currentUser) {
      sessionStorage.setItem(VAULT_SESSION_STATUS_KEY_PREFIX + currentUser.id, JSON.stringify(isUnlocked));
    }
  },

  isVaultSessionUnlocked(): boolean {
    const currentUser = authService.getCurrentUser(); 
    if (typeof window !== 'undefined' && currentUser) {
      const status = sessionStorage.getItem(VAULT_SESSION_STATUS_KEY_PREFIX + currentUser.id);
      return status ? JSON.parse(status) : false;
    }
    return false;
  },

  logout: (): void => {
    const currentUser = authService.getCurrentUser(); 
    if (typeof window !== 'undefined' && currentUser) {
      sessionStorage.removeItem(VAULT_SESSION_STATUS_KEY_PREFIX + currentUser.id);
    }
    removeLocalStorageItem(USER_STORAGE_KEY);
    removeLocalStorageItem(PENDING_2FA_USER_KEY);
  },

  getCurrentUser: (): StoredUser | null => {
    if (typeof window === 'undefined') return null;
    return getLocalStorageItem<StoredUser>(USER_STORAGE_KEY);
  },

  isAuthenticated: (): boolean => {
    if (typeof window === 'undefined') return false;
    return !!authService.getCurrentUser();
  },
};


    