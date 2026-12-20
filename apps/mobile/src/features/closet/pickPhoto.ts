import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { Photo } from '../../api/client';

const MAX_SIDE = 2000; // big enough to look sharp, small enough to upload fast on mobile data

/** Opens the camera or the photo library, then shrinks the photo and saves it as JPEG before upload. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<Photo | null> {
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return null;
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  return shrink(result.assets[0]);
}

/** Several photos from the library at once (up to 20), each shrunk the same way. */
export async function pickPhotos(): Promise<Photo[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: true,
    selectionLimit: 20,
  });
  if (result.canceled) return [];
  const photos: Photo[] = [];
  for (const asset of result.assets) photos.push(await shrink(asset)); // one by one, so a phone doesn't run out of memory
  return photos;
}

async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<Photo> {
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_SIDE || asset.height > MAX_SIDE) {
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
  if (Platform.OS === 'web') return { uri: saved.uri, blob: await (await fetch(saved.uri)).blob() };
  return { uri: saved.uri };
}
