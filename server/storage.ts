import { soundClips, triggerWords, settings, serverProfiles, type SoundClip, type InsertSoundClip, type TriggerWord, type InsertTriggerWord, type Settings, type InsertSettings, type ServerProfile, type InsertServerProfile } from "@shared/schema";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import fs from "fs";
import path from "path";

export interface IStorage {
  // Sound clips
  getSoundClips(): Promise<SoundClip[]>;
  getSoundClip(id: number): Promise<SoundClip | undefined>;
  createSoundClip(soundClip: InsertSoundClip): Promise<SoundClip>;
  deleteSoundClip(id: number): Promise<void>;
  
  // Trigger words
  getTriggerWords(): Promise<TriggerWord[]>;
  getTriggerWord(id: number): Promise<TriggerWord | undefined>;
  createTriggerWord(triggerWord: InsertTriggerWord): Promise<TriggerWord>;
  updateTriggerWord(id: number, triggerWord: Partial<InsertTriggerWord>): Promise<TriggerWord | undefined>;
  deleteTriggerWord(id: number): Promise<void>;
  getNextSoundClipForTrigger(triggerId: number): Promise<number | null>;
  
  // Settings
  getSettings(): Promise<Settings>;
  updateSettings(settings: Partial<InsertSettings>): Promise<Settings>;
  getNextDefaultResponse(): Promise<number | null>;

  // Profile export/import methods
  exportProfile(): Promise<any>;
  importProfile(profileData: any): Promise<void>;
  clearAllData(): Promise<void>;
  
  // Server profile storage methods
  saveProfileToServer(profileData: any, filename: string, readOnly?: boolean): Promise<void>;
  getServerProfiles(): Promise<ServerProfile[]>;
  loadProfileFromServer(filename: string): Promise<any>;
  deleteServerProfile(filename: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private soundClips: Map<number, SoundClip>;
  private triggerWords: Map<number, TriggerWord>;
  private settings: Settings;
  private currentSoundClipId: number;
  private currentTriggerWordId: number;

  constructor() {
    this.soundClips = new Map();
    this.triggerWords = new Map();
    this.settings = {
      id: 1,
      defaultResponseEnabled: true,
      defaultResponseSoundClipIds: [],
      defaultResponseDelay: 0,
      defaultResponseIndex: 0,
    };
    this.currentSoundClipId = 1;
    this.currentTriggerWordId = 1;
    
    // Ensure server profiles directory exists
    const serverProfilesDir = path.join(process.cwd(), "server-profiles");
    if (!fs.existsSync(serverProfilesDir)) {
      fs.mkdirSync(serverProfilesDir, { recursive: true });
    }
  }

  async getSoundClips(): Promise<SoundClip[]> {
    return Array.from(this.soundClips.values());
  }

  async getSoundClip(id: number): Promise<SoundClip | undefined> {
    return this.soundClips.get(id);
  }

  async createSoundClip(soundClip: InsertSoundClip): Promise<SoundClip> {
    const id = this.currentSoundClipId++;
    const newClip: SoundClip = {
      ...soundClip,
      id,
      isDefault: true, // All clips start as default clips
    };
    this.soundClips.set(id, newClip);
    return newClip;
  }

  async deleteSoundClip(id: number): Promise<void> {
    // Remove from any trigger words first
    for (const [triggerId, trigger] of this.triggerWords) {
      if (trigger.soundClipIds && trigger.soundClipIds.includes(id)) {
        const updatedIds = trigger.soundClipIds.filter(clipId => clipId !== id);
        this.triggerWords.set(triggerId, { ...trigger, soundClipIds: updatedIds });
      }
    }

    // Remove from settings default responses
    if (this.settings.defaultResponseSoundClipIds?.includes(id)) {
      const updatedIds = this.settings.defaultResponseSoundClipIds.filter(clipId => clipId !== id);
      this.settings = { ...this.settings, defaultResponseSoundClipIds: updatedIds };
    }

    // Delete file if it exists
    const clip = this.soundClips.get(id);
    if (clip) {
      try {
        const filePath = path.join(process.cwd(), "uploads", clip.filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (error) {
        console.warn(`Could not delete file ${clip.filename}:`, error);
      }
    }

    this.soundClips.delete(id);
  }

  async getTriggerWords(): Promise<TriggerWord[]> {
    return Array.from(this.triggerWords.values());
  }

  async getTriggerWord(id: number): Promise<TriggerWord | undefined> {
    return this.triggerWords.get(id);
  }

  async createTriggerWord(triggerWord: InsertTriggerWord): Promise<TriggerWord> {
    const id = this.currentTriggerWordId++;
    const newTrigger: TriggerWord = {
      ...triggerWord,
      id,
      currentIndex: 0,
    };
    this.triggerWords.set(id, newTrigger);

    // Update isDefault flag for associated sound clips
    if (triggerWord.soundClipIds) {
      for (const soundClipId of triggerWord.soundClipIds) {
        const clip = this.soundClips.get(soundClipId);
        if (clip) {
          this.soundClips.set(soundClipId, { ...clip, isDefault: false });
        }
      }
    }

    return newTrigger;
  }

  async updateTriggerWord(id: number, triggerWord: Partial<InsertTriggerWord>): Promise<TriggerWord | undefined> {
    const existing = this.triggerWords.get(id);
    if (!existing) return undefined;

    const updated = { ...existing, ...triggerWord };
    this.triggerWords.set(id, updated);

    // Update isDefault flag for sound clips
    await this.updateSoundClipDefaultFlags();

    return updated;
  }

  async deleteTriggerWord(id: number): Promise<void> {
    this.triggerWords.delete(id);

    // Update isDefault flag for all sound clips after trigger deletion
    await this.updateSoundClipDefaultFlags();
  }

  private async updateSoundClipDefaultFlags(): Promise<void> {
    // Reset all clips to default first
    for (const [clipId, clip] of this.soundClips) {
      this.soundClips.set(clipId, { ...clip, isDefault: true });
    }

    // Mark clips that are assigned to triggers as non-default
    for (const trigger of this.triggerWords.values()) {
      if (trigger.soundClipIds) {
        for (const soundClipId of trigger.soundClipIds) {
          const clip = this.soundClips.get(soundClipId);
          if (clip) {
            this.soundClips.set(soundClipId, { ...clip, isDefault: false });
          }
        }
      }
    }
  }

  async getNextSoundClipForTrigger(triggerId: number): Promise<number | null> {
    const trigger = this.triggerWords.get(triggerId);
    if (!trigger || !trigger.soundClipIds || trigger.soundClipIds.length === 0) {
      return null;
    }

    const currentIndex = trigger.currentIndex ?? 0;
    const nextIndex = (currentIndex + 1) % trigger.soundClipIds.length;
    
    this.triggerWords.set(triggerId, { ...trigger, currentIndex: nextIndex });
    
    return trigger.soundClipIds[currentIndex];
  }

  async getSettings(): Promise<Settings> {
    return this.settings;
  }

  async updateSettings(newSettings: Partial<InsertSettings>): Promise<Settings> {
    this.settings = { ...this.settings, ...newSettings };
    return this.settings;
  }

  async getNextDefaultResponse(): Promise<number | null> {
    if (!this.settings.defaultResponseSoundClipIds || this.settings.defaultResponseSoundClipIds.length === 0) {
      return null;
    }

    const currentIndex = this.settings.defaultResponseIndex ?? 0;
    const nextIndex = (currentIndex + 1) % this.settings.defaultResponseSoundClipIds.length;
    
    this.settings = { ...this.settings, defaultResponseIndex: nextIndex };
    
    return this.settings.defaultResponseSoundClipIds[currentIndex];
  }

  async exportProfile(): Promise<any> {
    const soundClipsList = Array.from(this.soundClips.values());
    const triggerWordsList = Array.from(this.triggerWords.values());

    // Read audio files and convert to base64
    const exportSoundClips = [];
    for (const clip of soundClipsList) {
      try {
        const filePath = path.join(process.cwd(), "uploads", clip.filename);
        let audioData = "";
        if (fs.existsSync(filePath)) {
          const buffer = fs.readFileSync(filePath);
          audioData = buffer.toString('base64');
        }
        exportSoundClips.push({
          name: clip.name,
          filename: clip.filename,
          format: clip.format,
          duration: clip.duration,
          size: clip.size,
          audioData,
        });
      } catch (error) {
        console.error(`Error reading audio file ${clip.filename}:`, error);
        // Include clip without audio data
        exportSoundClips.push({
          name: clip.name,
          filename: clip.filename,
          format: clip.format,
          duration: clip.duration,
          size: clip.size,
          audioData: "",
        });
      }
    }

    // Convert trigger words to use sound clip names instead of IDs
    const exportTriggerWords = [];
    for (const trigger of triggerWordsList) {
      const soundClipNames = [];
      if (trigger.soundClipIds) {
        for (const clipId of trigger.soundClipIds) {
          const clip = this.soundClips.get(clipId);
          if (clip) {
            soundClipNames.push(clip.name);
          }
        }
      }
      exportTriggerWords.push({
        phrase: trigger.phrase,
        soundClipNames,
        caseSensitive: trigger.caseSensitive || false,
        enabled: trigger.enabled !== false,
      });
    }

    // Convert settings to use sound clip names
    const defaultResponseSoundClipNames = [];
    if (this.settings.defaultResponseSoundClipIds) {
      for (const clipId of this.settings.defaultResponseSoundClipIds) {
        const clip = this.soundClips.get(clipId);
        if (clip) {
          defaultResponseSoundClipNames.push(clip.name);
        }
      }
    }

    return {
      version: "1.0",
      exportDate: new Date().toISOString(),
      soundClips: exportSoundClips,
      triggerWords: exportTriggerWords,
      settings: {
        defaultResponseEnabled: this.settings.defaultResponseEnabled || false,
        defaultResponseSoundClipNames,
        defaultResponseDelay: this.settings.defaultResponseDelay || 2000,
      },
    };
  }

  async importProfile(profileData: any): Promise<void> {
    // Clear existing data first
    await this.clearAllData();

    // Import sound clips
    const soundClipNameToId = new Map<string, number>();
    if (profileData.soundClips) {
      for (const profileClip of profileData.soundClips) {
        try {
          // Create sound clip record
          const newClip = await this.createSoundClip({
            name: profileClip.name,
            filename: profileClip.filename,
            format: profileClip.format,
            duration: profileClip.duration,
            size: profileClip.size,
            url: `/uploads/${profileClip.filename}`,
          });

          soundClipNameToId.set(profileClip.name, newClip.id);

          // Save audio file if data exists
          if (profileClip.audioData) {
            const filePath = path.join(process.cwd(), "uploads", profileClip.filename);
            const uploadsDir = path.dirname(filePath);
            if (!fs.existsSync(uploadsDir)) {
              fs.mkdirSync(uploadsDir, { recursive: true });
            }
            const buffer = Buffer.from(profileClip.audioData, 'base64');
            fs.writeFileSync(filePath, buffer);
          }
        } catch (error) {
          console.error(`Error importing sound clip ${profileClip.name}:`, error);
        }
      }
    }

    // Import trigger words
    if (profileData.triggerWords) {
      for (const profileTrigger of profileData.triggerWords) {
        try {
          const soundClipIds = [];
          for (const name of profileTrigger.soundClipNames || []) {
            const id = soundClipNameToId.get(name);
            if (id) {
              soundClipIds.push(id);
            }
          }

          await this.createTriggerWord({
            phrase: profileTrigger.phrase,
            soundClipIds,
            caseSensitive: profileTrigger.caseSensitive || false,
            enabled: profileTrigger.enabled !== false,
            currentIndex: 0,
          });
        } catch (error) {
          console.error(`Error importing trigger word ${profileTrigger.phrase}:`, error);
        }
      }
    }

    // Import settings
    if (profileData.settings) {
      const defaultResponseSoundClipIds = [];
      for (const name of profileData.settings.defaultResponseSoundClipNames || []) {
        const id = soundClipNameToId.get(name);
        if (id) {
          defaultResponseSoundClipIds.push(id);
        }
      }

      await this.updateSettings({
        defaultResponseEnabled: profileData.settings.defaultResponseEnabled || false,
        defaultResponseSoundClipIds,
        defaultResponseDelay: profileData.settings.defaultResponseDelay || 2000,
        defaultResponseIndex: 0,
      });
    }
  }

  async clearAllData(): Promise<void> {
    // Delete all sound clips and their files
    const existingSoundClips = await this.getSoundClips();
    for (const clip of existingSoundClips) {
      try {
        const filePath = path.join(process.cwd(), "uploads", clip.filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (error) {
        console.warn(`Could not delete file ${clip.filename}:`, error);
      }
    }

    // Clear in-memory data
    this.soundClips.clear();
    this.triggerWords.clear();
    
    // Reset settings to defaults
    this.settings = {
      id: 1,
      defaultResponseEnabled: false,
      defaultResponseSoundClipIds: [],
      defaultResponseDelay: 0,
      defaultResponseIndex: 0,
    };
    
    // Reset counters
    this.currentSoundClipId = 1;
    this.currentTriggerWordId = 1;
  }

  // File-based server profile storage methods
  async saveProfileToServer(profileData: any, filename: string, readOnly: boolean = false): Promise<void> {
    // Validate file size (10MB limit)
    const profileJson = JSON.stringify(profileData);
    const sizeInBytes = Buffer.byteLength(profileJson, 'utf8');
    const sizeInMB = sizeInBytes / (1024 * 1024);
    
    if (sizeInMB > 10) {
      throw new Error(`Profile size (${sizeInMB.toFixed(2)}MB) exceeds the 10MB limit`);
    }
    
    // Sanitize filename
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_') + '.json';
    const serverProfilesDir = path.join(process.cwd(), "server-profiles");
    
    if (!fs.existsSync(serverProfilesDir)) {
      fs.mkdirSync(serverProfilesDir, { recursive: true });
    }
    
    const filePath = path.join(serverProfilesDir, sanitizedFilename);
    
    // Check if profile already exists and is read-only
    if (fs.existsSync(filePath)) {
      const existingProfile = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (existingProfile.readOnly) {
        throw new Error(`Cannot overwrite read-only profile "${filename}"`);
      }
    }
    
    // Add read-only metadata to profile
    const profileWithMetadata = {
      ...profileData,
      readOnly,
      savedAt: new Date().toISOString()
    };
    
    // Save profile to server
    fs.writeFileSync(filePath, JSON.stringify(profileWithMetadata), 'utf8');
  }

  async getServerProfiles(): Promise<ServerProfile[]> {
    const serverProfilesDir = path.join(process.cwd(), "server-profiles");
    
    if (!fs.existsSync(serverProfilesDir)) {
      return [];
    }
    
    const files = fs.readdirSync(serverProfilesDir);
    const profiles = [];
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const filePath = path.join(serverProfilesDir, file);
          const profileData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          profiles.push({
            id: profiles.length + 1,
            name: file.replace('.json', ''),
            data: JSON.stringify(profileData),
            size: fs.statSync(filePath).size,
            readOnly: profileData.readOnly || false,
            createdAt: new Date(profileData.savedAt || fs.statSync(filePath).ctime),
            updatedAt: new Date(profileData.savedAt || fs.statSync(filePath).mtime),
          });
        } catch (error) {
          // If we can't read the profile, skip it
          console.warn(`Could not read profile ${file}:`, error);
        }
      }
    }
    
    return profiles;
  }

  async loadProfileFromServer(filename: string): Promise<any> {
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_') + '.json';
    const serverProfilesDir = path.join(process.cwd(), "server-profiles");
    const filePath = path.join(serverProfilesDir, sanitizedFilename);
    
    if (!fs.existsSync(filePath)) {
      throw new Error(`Profile "${filename}" not found on server`);
    }
    
    const profileJson = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(profileJson);
  }

  async deleteServerProfile(filename: string): Promise<void> {
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_') + '.json';
    const serverProfilesDir = path.join(process.cwd(), "server-profiles");
    const filePath = path.join(serverProfilesDir, sanitizedFilename);
    
    if (fs.existsSync(filePath)) {
      // Check if profile is read-only
      try {
        const profileData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (profileData.readOnly) {
          throw new Error(`Cannot delete read-only profile "${filename}"`);
        }
      } catch (error: any) {
        if (error.message.includes('read-only')) {
          throw error;
        }
        // If we can't read the file, allow deletion anyway
      }
      
      fs.unlinkSync(filePath);
    }
  }
}

// Database storage class for PostgreSQL integration
export class DatabaseStorage implements IStorage {
  private db;
  
  constructor() {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL must be set");
    }
    
    const sql = neon(process.env.DATABASE_URL);
    this.db = drizzle(sql, { schema: { soundClips, triggerWords, settings, serverProfiles } });
  }

  // For DatabaseStorage, we'll use the existing MemStorage methods for sound clips and triggers
  // since the current app is designed to work with session-based data
  // Only server profiles will use the database
  private memStorage = new MemStorage();

  async getSoundClips(): Promise<SoundClip[]> {
    return this.memStorage.getSoundClips();
  }

  async getSoundClip(id: number): Promise<SoundClip | undefined> {
    return this.memStorage.getSoundClip(id);
  }

  async createSoundClip(soundClip: InsertSoundClip): Promise<SoundClip> {
    return this.memStorage.createSoundClip(soundClip);
  }

  async deleteSoundClip(id: number): Promise<void> {
    return this.memStorage.deleteSoundClip(id);
  }

  async getTriggerWords(): Promise<TriggerWord[]> {
    return this.memStorage.getTriggerWords();
  }

  async getTriggerWord(id: number): Promise<TriggerWord | undefined> {
    return this.memStorage.getTriggerWord(id);
  }

  async createTriggerWord(triggerWord: InsertTriggerWord): Promise<TriggerWord> {
    return this.memStorage.createTriggerWord(triggerWord);
  }

  async updateTriggerWord(id: number, triggerWord: Partial<InsertTriggerWord>): Promise<TriggerWord | undefined> {
    return this.memStorage.updateTriggerWord(id, triggerWord);
  }

  async deleteTriggerWord(id: number): Promise<void> {
    return this.memStorage.deleteTriggerWord(id);
  }

  async getNextSoundClipForTrigger(triggerId: number): Promise<number | null> {
    return this.memStorage.getNextSoundClipForTrigger(triggerId);
  }

  async getSettings(): Promise<Settings> {
    return this.memStorage.getSettings();
  }

  async updateSettings(newSettings: Partial<InsertSettings>): Promise<Settings> {
    return this.memStorage.updateSettings(newSettings);
  }

  async getNextDefaultResponse(): Promise<number | null> {
    return this.memStorage.getNextDefaultResponse();
  }

  async exportProfile(): Promise<any> {
    return this.memStorage.exportProfile();
  }

  async importProfile(profileData: any): Promise<void> {
    return this.memStorage.importProfile(profileData);
  }

  async clearAllData(): Promise<void> {
    return this.memStorage.clearAllData();
  }

  // Server profile storage methods - using PostgreSQL database
  async saveProfileToServer(profileData: any, filename: string, readOnly: boolean = false): Promise<void> {
    const profileJson = JSON.stringify(profileData);
    const sizeInBytes = Buffer.byteLength(profileJson, 'utf8');
    const sizeInMB = sizeInBytes / (1024 * 1024);
    
    if (sizeInMB > 10) {
      throw new Error(`Profile size (${sizeInMB.toFixed(2)}MB) exceeds the 10MB limit`);
    }

    // Check if profile exists
    const [existing] = await this.db.select().from(serverProfiles).where(eq(serverProfiles.name, filename));
    
    if (existing) {
      if (existing.readOnly) {
        throw new Error(`Cannot overwrite read-only profile "${filename}"`);
      }
      // Update existing profile
      await this.db.update(serverProfiles)
        .set({ 
          profileData: profileJson, 
          size: sizeInBytes, 
          readOnly,
          updatedAt: new Date()
        })
        .where(eq(serverProfiles.name, filename));
    } else {
      // Create new profile
      await this.db.insert(serverProfiles).values({
        name: filename,
        profileData: profileJson,
        size: sizeInBytes,
        readOnly
      });
    }
  }

  async getServerProfiles(): Promise<ServerProfile[]> {
    return await this.db.select().from(serverProfiles);
  }

  async loadProfileFromServer(filename: string): Promise<any> {
    const [profile] = await this.db.select().from(serverProfiles).where(eq(serverProfiles.name, filename));
    
    if (!profile) {
      throw new Error(`Profile "${filename}" not found on server`);
    }
    
    return JSON.parse(profile.profileData);
  }

  async deleteServerProfile(filename: string): Promise<void> {
    const [profile] = await this.db.select().from(serverProfiles).where(eq(serverProfiles.name, filename));
    
    if (!profile) {
      return; // Profile doesn't exist, nothing to delete
    }
    
    if (profile.readOnly) {
      throw new Error(`Cannot delete read-only profile "${filename}"`);
    }
    
    await this.db.delete(serverProfiles).where(eq(serverProfiles.name, filename));
  }
}

// Use memory storage for session-based data, database storage for server profiles
export const storage = new MemStorage();
export const dbStorage = new DatabaseStorage();