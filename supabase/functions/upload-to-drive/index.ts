// @ts-nocheck

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const getAccessToken = async () => {
  const serviceAccountText = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") || "";

  if (!serviceAccountText) {
    throw new Error("Thiếu GOOGLE_SERVICE_ACCOUNT_JSON.");
  }

  const serviceAccount = JSON.parse(serviceAccountText);

  const now = Math.floor(Date.now() / 1000);

  const header = {
    alg: "RS256",
    typ: "JWT",
  };

  const payload = {
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/drive.file",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };

  const encoder = new TextEncoder();

  const base64UrlEncode = (input: string | Uint8Array) => {
    const bytes =
      typeof input === "string" ? encoder.encode(input) : input;

    let binary = "";

    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });

    return btoa(binary)
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
  };

  const unsignedToken = `${base64UrlEncode(
    JSON.stringify(header)
  )}.${base64UrlEncode(JSON.stringify(payload))}`;

  const privateKeyPem = serviceAccount.private_key;

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    encoder.encode(unsignedToken)
  );

  const jwt = `${unsignedToken}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok) {
    console.error("Google token error:", tokenData);
    throw new Error(tokenData.error_description || "Không lấy được Google access token.");
  }

  return tokenData.access_token;
};

const pemToArrayBuffer = (pem: string) => {
  const base64 = pem
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replaceAll("\\n", "")
    .replaceAll("\n", "")
    .trim();

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer;
};

const uploadFileToDrive = async ({
  file,
  fileName,
  mimeType,
  folderId,
}: {
  file: File;
  fileName: string;
  mimeType: string;
  folderId: string;
}) => {
  const accessToken = await getAccessToken();

  const metadata = {
    name: fileName,
    parents: folderId ? [folderId] : undefined,
  };

  const form = new FormData();

  form.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], {
      type: "application/json",
    })
  );

  form.append("file", file, fileName);

  const uploadResponse = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  const uploadData = await uploadResponse.json();

  if (!uploadResponse.ok) {
    console.error("Google Drive upload error:", uploadData);
    throw new Error(uploadData.error?.message || "Không upload được file lên Google Drive.");
  }

  return uploadData;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey =
      Deno.env.get("SERVICE_ROLE_KEY") ||
      Deno.env.get("PIS_SERVICE_ROLE_KEY") ||
      "";

    const driveFolderId = Deno.env.get("GOOGLE_DRIVE_FOLDER_ID") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Thiếu SUPABASE_URL hoặc SERVICE_ROLE_KEY.");
    }

    if (!driveFolderId) {
      throw new Error("Thiếu GOOGLE_DRIVE_FOLDER_ID.");
    }

    const formData = await req.formData();

    const file = formData.get("file") as File;
    const moduleKey = String(formData.get("module_key") || "general");
    const recordId = String(formData.get("record_id") || "");
    const uploadedBy = String(formData.get("uploaded_by") || "");
    const uploadedByUsername = String(
      formData.get("uploaded_by_username") || ""
    );

    if (!file) {
      throw new Error("Chưa có file upload.");
    }

    const originalFileName = file.name || "file";
    const safeFileName = `${Date.now()}_${originalFileName}`;
    const mimeType = file.type || "application/octet-stream";

    const driveFile = await uploadFileToDrive({
      file,
      fileName: safeFileName,
      mimeType,
      folderId: driveFolderId,
    });

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: savedFile, error: saveError } = await supabase
      .from("pis_files")
      .insert({
        module_key: moduleKey,
        record_id: recordId || null,

        file_name: originalFileName,
        mime_type: mimeType,
        file_size: Number(file.size || 0),

        drive_file_id: driveFile.id,
        drive_web_view_link: driveFile.webViewLink || null,
        drive_web_content_link: driveFile.webContentLink || null,

        uploaded_by: uploadedBy || null,
        uploaded_by_username: uploadedByUsername || "",
      })
      .select("*")
      .single();

    if (saveError) throw saveError;

    return new Response(
      JSON.stringify({
        ok: true,
        file: savedFile,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (error) {
    console.error("upload-to-drive error:", error);

    return new Response(
      JSON.stringify({
        ok: false,
        error: error?.message || String(error),
      }),
      {
        status: 400,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  }
});