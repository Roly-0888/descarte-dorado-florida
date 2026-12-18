import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

// Importing these plugins registers their JavaScript bridges with Capacitor.
window.NativeShareBridge = { Filesystem, Share };
