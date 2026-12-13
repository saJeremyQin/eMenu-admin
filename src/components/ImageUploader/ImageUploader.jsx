import React, { useState, useRef, useEffect } from 'react';
import { fetchAuthSession } from 'aws-amplify/auth';
import backendConfig from '../../config/backend-config';
import styles from './ImageUploader.module.scss';

// After the PUT, the image processor writes the resized JPEG; poll for it every 2s, up to ~20s.
const POLL_INTERVAL_MS = 2000;
const POLL_ATTEMPTS = 10;

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Formats the backend processes. WebP is converted to JPEG here first (the image processor can't read it).
const ACCEPTED_TYPES = 'image/jpeg,image/png,image/gif,image/webp';

/**
 * The backend's image processor can't read WebP, so convert WebP to JPEG in the browser.
 * Transparent areas become white (JPEG has no transparency). Other files pass through unchanged.
 */
async function toUploadableFile(file) {
  if (file.type !== 'image/webp') return file;

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not convert the WebP image'))),
      'image/jpeg',
      0.92
    );
  });
  return new File([blob], file.name.replace(/\.webp$/i, '') + '.jpg', { type: 'image/jpeg' });
}

/**
 * Built-in upload: presign -> PUT to S3 -> poll for the processed image -> return its public URL.
 * Logs nothing on success: the presign request carries the user's ID token.
 * @param {File} file - The file to upload
 * @param {string} imageType - 'dish-image' or 'restaurant-logo' (determines which S3 bucket)
 * @returns {Promise<string>} - Public URL of the processed image
 */
async function builtInUploadFn(originalFile, imageType) {
  const file = await toUploadableFile(originalFile);

  const session = await fetchAuthSession({ forceRefresh: false });
  const token = session.tokens?.idToken?.toString();
  if (!token) throw new Error('You are signed out. Please sign in again.');

  const presignResp = await fetch(backendConfig.presignedUrlGenerator, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ authToken: token, fileName: file.name, contentType: file.type, imageType })
  });
  if (!presignResp.ok) {
    const err = await presignResp.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Could not start the upload');
  }
  const { presignedUrl, expectedProcessedKey, s3Bucket } = await presignResp.json();

  const uploadResp = await fetch(presignedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file
  });
  if (!uploadResp.ok) throw new Error('Upload to storage failed');

  const fallbackBucket = imageType === 'restaurant-logo'
    ? backendConfig.restaurantAssetsBucket
    : backendConfig.dishImagesBucket;
  const publicUrl = `https://${s3Bucket || fallbackBucket}.s3.${backendConfig.s3Region}.amazonaws.com/${expectedProcessedKey}`;

  // S3 answers 403 (not 404) until the processed object exists, so keep polling on any non-OK status.
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);
    try {
      const head = await fetch(publicUrl, { method: 'HEAD' });
      if (head.ok) return publicUrl;
    } catch {
      // network blip: try again on the next attempt
    }
  }
  throw new Error('The image is taking too long to process. Please try again.');
}

/**
 * Image picker that uploads as soon as a file is chosen.
 * @param {Object} props
 * @param {string|null} props.imageUrl - Current image URL to display
 * @param {Function} props.onUpload - Called with the public URL when an upload completes
 * @param {Function} props.onUploadingChange - Called with true when an upload starts and false when it ends;
 *   use it to disable the form's submit button meanwhile
 * @param {string} props.accept - File input accept attribute (default: JPEG, PNG, GIF, WebP)
 * @param {number} props.maxSizeMB - Max file size in MB (default: 5)
 * @param {string} props.imageType - 'dish-image' or 'restaurant-logo' (determines S3 bucket)
 * @param {Function} props.uploadFn - Optional custom upload function (file) => Promise<url>
 * @param {number} props.previewSize - Preview box size in pixels (default: 200)
 * @param {string} props.className - Additional CSS class
 */
export default function ImageUploader({
  imageUrl = null,
  onUpload,
  onUploadingChange,
  accept = ACCEPTED_TYPES,
  maxSizeMB = 5,
  imageType = 'dish-image', // 'dish-image' | 'restaurant-logo'
  uploadFn = null, // optional override
  previewSize = 200,
  className = ''
}) {
  const [preview, setPreview] = useState(imageUrl);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [failedFile, setFailedFile] = useState(null); // kept for "Try again"
  const inputRef = useRef();
  const savedUrlRef = useRef(imageUrl); // last image that is really uploaded: shown again if an upload fails
  const mountedRef = useRef(true);
  const onUploadingChangeRef = useRef(onUploadingChange);
  onUploadingChangeRef.current = onUploadingChange;

  // Follow the parent's image (e.g. a different dish opened) unless an upload is in progress.
  useEffect(() => {
    if (uploading) return;
    savedUrlRef.current = imageUrl;
    setPreview(imageUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  // If the form closes mid-upload, tell the parent the upload is over, and ignore its result.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      onUploadingChangeRef.current?.(false);
    };
  }, []);

  async function startUpload(file) {
    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    setError(null);
    setFailedFile(null);
    setUploading(true);
    onUploadingChangeRef.current?.(true);

    try {
      const url = await (uploadFn ? uploadFn(file) : builtInUploadFn(file, imageType));
      if (!mountedRef.current) return;
      savedUrlRef.current = url;
      setPreview(url);
      onUpload && onUpload(url);
    } catch (err) {
      console.error('Image upload failed:', err?.message || err);
      if (!mountedRef.current) return;
      setPreview(savedUrlRef.current); // don't leave the unsaved local file on screen
      setError(err?.message || 'Upload failed');
      setFailedFile(file);
    } finally {
      URL.revokeObjectURL(localUrl);
      if (mountedRef.current) {
        setUploading(false);
        onUploadingChangeRef.current?.(false);
      }
    }
  }

  function handleSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // so choosing the same file again still fires onChange
    if (!file) return;
    if (file.size > maxSizeMB * 1024 * 1024) {
      setError(`The image is larger than ${maxSizeMB}MB`);
      setFailedFile(null);
      return;
    }
    startUpload(file);
  }

  return (
    <div className={`${styles.uploader} ${className}`}>
      <div className={styles.previewWrap} style={{ width: previewSize, height: previewSize }}>
        {preview ? (
          <>
            <img src={preview} alt="preview" className={styles.preview} />
            {uploading && (
              <div className={styles.processingOverlay}>
                <div className={styles.processingText}>Uploading...</div>
              </div>
            )}
          </>
        ) : (
          <div className={styles.noImage}>No image</div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className={styles.hiddenInput}
        onChange={handleSelect}
      />

      <div className={styles.buttonRow}>
        <button
          type="button"
          className={styles.selectButton}
          onClick={() => inputRef.current.click()}
          disabled={uploading}
        >
          {preview && !uploading ? 'Change Image' : 'Select Image'}
        </button>

        {failedFile && !uploading && (
          <button type="button" className={styles.retryButton} onClick={() => startUpload(failedFile)}>
            Try again
          </button>
        )}
      </div>

      <div className={styles.hintText}>
        JPG, PNG, WebP or GIF. Max {maxSizeMB}MB. Uploads as soon as you choose it.
      </div>

      {error && <div className={styles.errorText}>{error}</div>}
    </div>
  );
}
