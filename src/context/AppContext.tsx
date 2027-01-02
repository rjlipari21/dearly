import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  downloadDeviceAIModel,
  getDeviceAIStatus,
  subscribeToDownloadProgress,
  warmupDeviceAI,
  type DeviceAIDownloadProgressEvent,
  type DeviceAIStatus,
} from '../../modules/device-ai';
import { generateUniqueWifeText } from '../engine/generator';
import { syncDailyReminders } from '../services/notifications';
import {
  DEFAULT_IMPORTANT_DATES,
  DEFAULT_PROFILE,
  DEFAULT_REMINDERS,
  DEFAULT_VAULT,
  loadAppState,
  saveCloudAlbums,
  saveDesignMode,
  saveHistory,
  saveImportantDates,
  savePhotoMemories,
  saveProfile,
  saveReminders,
  saveVault,
} from '../services/storage';
import { FluidThemeProvider } from '../theme/ThemeContext';
import type {
  ConnectedCloudAlbum,
  DesignMode,
  GeneratedDraft,
  GenerationRequest,
  HistoryEntry,
  ImportantDate,
  ImportantDateKind,
  ReminderSettings,
  ScannedPhotoMemory,
  VaultCategory,
  VaultItem,
  WifeProfile,
} from '../types';

interface AppContextValue {
  hydrated: boolean;
  profile: WifeProfile;
  vault: VaultItem[];
  importantDates: ImportantDate[];
  designMode: DesignMode;
  photoMemories: ScannedPhotoMemory[];
  cloudAlbums: ConnectedCloudAlbum[];
  selectedPhotoMemoryId: string | null;
  history: HistoryEntry[];
  reminders: ReminderSettings;
  aiStatus: DeviceAIStatus;
  downloadProgress: DeviceAIDownloadProgressEvent | null;
  currentDraft: GeneratedDraft | null;
  isGenerating: boolean;
  updateProfile: (patch: Partial<WifeProfile>) => void;
  updateDesignMode: (mode: DesignMode) => void;
  addVaultItem: (category: VaultCategory, text: string) => void;
  deleteVaultItem: (id: string) => void;
  addImportantDate: (label: string, date: string, kind: ImportantDateKind, note?: string) => void;
  deleteImportantDate: (id: string) => void;
  addCloudAlbum: (album: ConnectedCloudAlbum) => void;
  updateCloudAlbumMeta: (id: string, patch: Partial<ConnectedCloudAlbum>) => void;
  deleteCloudAlbum: (id: string) => void;
  addScannedPhotoMemories: (items: ScannedPhotoMemory[]) => void;
  updatePhotoMemorySummary: (id: string, sceneSummary: string) => void;
  deletePhotoMemory: (id: string) => void;
  clearPhotoMemories: () => void;
  selectPhotoMemoryForCompose: (id: string | null) => void;
  savePhotoMemoryToVault: (memory: ScannedPhotoMemory) => void;
  updateReminders: (patch: Partial<ReminderSettings>) => Promise<string>;
  refreshAIStatus: () => Promise<DeviceAIStatus>;
  warmupAI: () => Promise<boolean>;
  downloadNativeModel: () => Promise<string>;
  generateDraft: (request: GenerationRequest) => Promise<GeneratedDraft>;
  updateDraftText: (text: string) => void;
  updateDraftPhoto: (uri?: string, summary?: string, memoryId?: string) => void;
  recordDraftUsage: (
    draft: GeneratedDraft,
    sentVia: 'sms' | 'whatsapp' | 'copy' | 'share',
    markAsSent?: boolean
  ) => HistoryEntry;
  toggleHistoryFavorite: (id: string) => void;
  deleteHistoryItem: (id: string) => void;
  clearHistory: () => void;
}

const INITIAL_AI_STATUS: DeviceAIStatus = {
  available: false,
  engine: 'local-fallback',
  engineName: 'Checking On-Device AI...',
  status: 'unavailable',
  reason: 'Detecting Apple Intelligence / Gemini Nano availability...',
  supportsDownload: false,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [profile, setProfile] = useState<WifeProfile>(DEFAULT_PROFILE);
  const [vault, setVault] = useState<VaultItem[]>(DEFAULT_VAULT);
  const [importantDates, setImportantDates] = useState<ImportantDate[]>(
    DEFAULT_IMPORTANT_DATES
  );
  const [designMode, setDesignMode] = useState<DesignMode>('auto');
  const [photoMemories, setPhotoMemories] = useState<ScannedPhotoMemory[]>([]);
  const [cloudAlbums, setCloudAlbums] = useState<ConnectedCloudAlbum[]>([]);
  const [selectedPhotoMemoryId, setSelectedPhotoMemoryId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [reminders, setReminders] = useState<ReminderSettings>(DEFAULT_REMINDERS);
  const [aiStatus, setAiStatus] = useState<DeviceAIStatus>(INITIAL_AI_STATUS);
  const [downloadProgress, setDownloadProgress] =
    useState<DeviceAIDownloadProgressEvent | null>(null);
  const [currentDraft, setCurrentDraft] = useState<GeneratedDraft | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const refreshAIStatus = useCallback(async () => {
    const status = await getDeviceAIStatus();
    setAiStatus(status);
    return status;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [persisted, status] = await Promise.all([
        loadAppState(),
        getDeviceAIStatus(),
      ]);
      if (!active) return;
      setProfile(persisted.profile);
      setVault(persisted.vault);
      setImportantDates(persisted.importantDates);
      setDesignMode(persisted.designMode);
      setPhotoMemories(persisted.photoMemories);
      setCloudAlbums(persisted.cloudAlbums);
      setHistory(persisted.history);
      setReminders(persisted.reminders);
      setAiStatus(status);
      setHydrated(true);

      if (status.available) {
        warmupDeviceAI().catch(() => {});
      }
    })();

    const unsubscribe = subscribeToDownloadProgress((event) => {
      setDownloadProgress(event);
      if (event.state === 'completed' || event.state === 'failed') {
        getDeviceAIStatus().then(setAiStatus).catch(() => {});
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const updateProfile = useCallback((patch: Partial<WifeProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next).catch(() => {});
      return next;
    });
  }, []);

  const updateDesignMode = useCallback((mode: DesignMode) => {
    setDesignMode(mode);
    saveDesignMode(mode).catch(() => {});
  }, []);

  const addVaultItem = useCallback((category: VaultCategory, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const item: VaultItem = {
      id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category,
      text: trimmed,
      createdAt: new Date().toISOString(),
      useCount: 0,
    };
    setVault((prev) => {
      const next = [item, ...prev];
      saveVault(next).catch(() => {});
      return next;
    });
  }, []);

  const deleteVaultItem = useCallback((id: string) => {
    setVault((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveVault(next).catch(() => {});
      return next;
    });
  }, []);

  const addImportantDate = useCallback(
    (label: string, date: string, kind: ImportantDateKind, note?: string) => {
      const cleanLabel = label.trim();
      const cleanDate = date.trim();
      if (!cleanLabel || !cleanDate) return;
      const entry: ImportantDate = {
        id: `date_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: cleanLabel,
        date: cleanDate,
        kind,
        note: note?.trim() || undefined,
        createdAt: new Date().toISOString(),
      };
      setImportantDates((prev) => {
        const next = [entry, ...prev];
        saveImportantDates(next).catch(() => {});
        return next;
      });
    },
    []
  );

  const deleteImportantDate = useCallback((id: string) => {
    setImportantDates((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveImportantDates(next).catch(() => {});
      return next;
    });
  }, []);

  const addCloudAlbum = useCallback((album: ConnectedCloudAlbum) => {
    setCloudAlbums((prev) => {
      const filtered = prev.filter((a) => a.shareUrl !== album.shareUrl);
      const next = [album, ...filtered];
      saveCloudAlbums(next).catch(() => {});
      return next;
    });
  }, []);

  const updateCloudAlbumMeta = useCallback(
    (id: string, patch: Partial<ConnectedCloudAlbum>) => {
      setCloudAlbums((prev) => {
        const next = prev.map((a) => (a.id === id ? { ...a, ...patch } : a));
        saveCloudAlbums(next).catch(() => {});
        return next;
      });
    },
    []
  );

  const deleteCloudAlbum = useCallback((id: string) => {
    setCloudAlbums((prev) => {
      const next = prev.filter((a) => a.id !== id);
      saveCloudAlbums(next).catch(() => {});
      return next;
    });
  }, []);

  const addScannedPhotoMemories = useCallback((items: ScannedPhotoMemory[]) => {
    if (items.length === 0) return;
    setPhotoMemories((prev) => {
      const existingAssets = new Set(prev.map((m) => m.assetId));
      const fresh = items.filter((item) => !existingAssets.has(item.assetId));
      const next = [...fresh, ...prev].slice(0, 120);
      savePhotoMemories(next).catch(() => {});
      return next;
    });
  }, []);

  const updatePhotoMemorySummary = useCallback((id: string, sceneSummary: string) => {
    const trimmed = sceneSummary.trim();
    if (!trimmed) return;
    setPhotoMemories((prev) => {
      const next = prev.map((m) =>
        m.id === id ? { ...m, sceneSummary: trimmed } : m
      );
      savePhotoMemories(next).catch(() => {});
      return next;
    });
  }, []);

  const deletePhotoMemory = useCallback((id: string) => {
    setPhotoMemories((prev) => {
      const next = prev.filter((m) => m.id !== id);
      savePhotoMemories(next).catch(() => {});
      return next;
    });
    setSelectedPhotoMemoryId((prev) => (prev === id ? null : prev));
  }, []);

  const clearPhotoMemories = useCallback(() => {
    setPhotoMemories([]);
    setSelectedPhotoMemoryId(null);
    savePhotoMemories([]).catch(() => {});
  }, []);

  const selectPhotoMemoryForCompose = useCallback((id: string | null) => {
    setSelectedPhotoMemoryId(id);
  }, []);

  const savePhotoMemoryToVault = useCallback(
    (memory: ScannedPhotoMemory) => {
      addVaultItem('memory', memory.sceneSummary);
    },
    [addVaultItem]
  );

  const updateReminders = useCallback(
    async (patch: Partial<ReminderSettings>): Promise<string> => {
      let nextSettings: ReminderSettings = reminders;
      setReminders((prev) => {
        nextSettings = { ...prev, ...patch };
        saveReminders(nextSettings).catch(() => {});
        return nextSettings;
      });
      const result = await syncDailyReminders(nextSettings, profile.wifeName);
      return result.message;
    },
    [profile.wifeName, reminders]
  );

  const warmupAI = useCallback(async () => {
    return warmupDeviceAI();
  }, []);

  const downloadNativeModel = useCallback(async () => {
    const result = await downloadDeviceAIModel();
    await refreshAIStatus();
    return result.message;
  }, [refreshAIStatus]);

  const generateDraft = useCallback(
    async (request: GenerationRequest): Promise<GeneratedDraft> => {
      setIsGenerating(true);
      try {
        const draft = await generateUniqueWifeText({
          profile,
          vault,
          importantDates,
          history,
          request,
        });
        setCurrentDraft(draft);
        return draft;
      } finally {
        setIsGenerating(false);
      }
    },
    [history, importantDates, profile, vault]
  );

  const updateDraftText = useCallback((text: string) => {
    setCurrentDraft((prev) => (prev ? { ...prev, text } : prev));
  }, []);

  const updateDraftPhoto = useCallback(
    (uri?: string, summary?: string, memoryId?: string) => {
      setCurrentDraft((prev) =>
        prev
          ? {
              ...prev,
              photoMemoryUri: uri,
              photoMemorySummary: summary ?? prev.photoMemorySummary,
              photoMemoryId: memoryId ?? prev.photoMemoryId,
            }
          : prev
      );
    },
    []
  );

  const recordDraftUsage = useCallback(
    (
      draft: GeneratedDraft,
      sentVia: 'sms' | 'whatsapp' | 'copy' | 'share',
      markAsSent = true
    ): HistoryEntry => {
      const now = new Date().toISOString();
      const usedVaultIds = draft.usedVaultItems.map((item) => item.id);

      const entry: HistoryEntry = {
        id: draft.id,
        text: draft.text.trim(),
        occasion: draft.occasion,
        tone: draft.tone,
        length: draft.length,
        engine: draft.engine,
        uniquenessScore: draft.uniqueness.score,
        usedVaultIds,
        photoMemoryId: draft.photoMemoryId,
        createdAt: draft.createdAt,
        sentAt: markAsSent ? now : undefined,
        sentVia,
        isFavorite: false,
        contextNote: draft.contextNote,
      };

      setHistory((prev) => {
        const existingIndex = prev.findIndex((h) => h.id === draft.id);
        let next: HistoryEntry[];
        if (existingIndex >= 0) {
          next = prev.map((h, i) =>
            i === existingIndex
              ? {
                  ...h,
                  text: entry.text,
                  sentAt: markAsSent ? now : h.sentAt,
                  sentVia,
                }
              : h
          );
        } else {
          next = [entry, ...prev];
        }
        saveHistory(next).catch(() => {});
        return next;
      });

      if (usedVaultIds.length > 0) {
        setVault((prev) => {
          const next = prev.map((item) =>
            usedVaultIds.includes(item.id)
              ? { ...item, useCount: item.useCount + 1, lastUsedAt: now }
              : item
          );
          saveVault(next).catch(() => {});
          return next;
        });
      }

      if (draft.photoMemoryId) {
        setPhotoMemories((prev) => {
          const next = prev.map((m) =>
            m.id === draft.photoMemoryId
              ? { ...m, usedCount: m.usedCount + 1, lastUsedAt: now }
              : m
          );
          savePhotoMemories(next).catch(() => {});
          return next;
        });
      }

      return entry;
    },
    []
  );

  const toggleHistoryFavorite = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
      );
      saveHistory(next).catch(() => {});
      return next;
    });
  }, []);

  const deleteHistoryItem = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next).catch(() => {});
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]).catch(() => {});
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      profile,
      vault,
      importantDates,
      designMode,
      photoMemories,
      cloudAlbums,
      selectedPhotoMemoryId,
      history,
      reminders,
      aiStatus,
      downloadProgress,
      currentDraft,
      isGenerating,
      updateProfile,
      updateDesignMode,
      addVaultItem,
      deleteVaultItem,
      addImportantDate,
      deleteImportantDate,
      addCloudAlbum,
      updateCloudAlbumMeta,
      deleteCloudAlbum,
      addScannedPhotoMemories,
      updatePhotoMemorySummary,
      deletePhotoMemory,
      clearPhotoMemories,
      selectPhotoMemoryForCompose,
      savePhotoMemoryToVault,
      updateReminders,
      refreshAIStatus,
      warmupAI,
      downloadNativeModel,
      generateDraft,
      updateDraftText,
      updateDraftPhoto,
      recordDraftUsage,
      toggleHistoryFavorite,
      deleteHistoryItem,
      clearHistory,
    }),
    [
      hydrated,
      profile,
      vault,
      importantDates,
      designMode,
      photoMemories,
      cloudAlbums,
      selectedPhotoMemoryId,
      history,
      reminders,
      aiStatus,
      downloadProgress,
      currentDraft,
      isGenerating,
      updateProfile,
      updateDesignMode,
      addVaultItem,
      deleteVaultItem,
      addImportantDate,
      deleteImportantDate,
      addCloudAlbum,
      updateCloudAlbumMeta,
      deleteCloudAlbum,
      addScannedPhotoMemories,
      updatePhotoMemorySummary,
      deletePhotoMemory,
      clearPhotoMemories,
      selectPhotoMemoryForCompose,
      savePhotoMemoryToVault,
      updateReminders,
      refreshAIStatus,
      warmupAI,
      downloadNativeModel,
      generateDraft,
      updateDraftText,
      updateDraftPhoto,
      recordDraftUsage,
      toggleHistoryFavorite,
      deleteHistoryItem,
      clearHistory,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <FluidThemeProvider designMode={designMode}>{children}</FluidThemeProvider>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
