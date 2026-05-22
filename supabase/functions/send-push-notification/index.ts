// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "https://esm.sh/web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.");
    }

    if (!vapidPublicKey || !vapidPrivateKey) {
      throw new Error("Thiếu VAPID_PUBLIC_KEY hoặc VAPID_PRIVATE_KEY.");
    }

    webpush.setVapidDetails(
      "mailto:noreply.duoc.tth@gmail.com",
      vapidPublicKey,
      vapidPrivateKey
    );

    const body = await req.json();

    const receiverEmployeeCode = String(
      body.receiver_employee_code || ""
    ).trim();

    const title = body.title || "PIS";
    const message = body.body || "Bạn có thông báo mới.";
    const targetUrl = body.target_url || "/";

    if (!receiverEmployeeCode) {
      throw new Error("Thiếu receiver_employee_code.");
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: subscriptions, error: subError } = await supabase
      .from("push_subscriptions")
      .select("*")
      .eq("employee_code", receiverEmployeeCode)
      .eq("is_active", true);

    if (subError) throw subError;

    await supabase.from("app_notifications").insert({
  receiver_employee_code: receiverEmployeeCode,
  title,
  body: message,
  module_key: body.module_key || "schedule",
  action_key: body.action_key || "push",
  target_url: targetUrl,
  target_table: body.target_table || body.targetTable || null,
  target_id: body.target_id || body.targetId || null,
  is_withdrawn: false,
});

    const results = [];

    for (const item of subscriptions || []) {
      try {
        await webpush.sendNotification(
          item.subscription_json,
          JSON.stringify({
            title,
            body: message,
            url: targetUrl,
          })
        );

        results.push({
          endpoint: item.endpoint,
          ok: true,
        });
      } catch (error) {
        console.error("Lỗi gửi push:", error);

        results.push({
          endpoint: item.endpoint,
          ok: false,
          error: error?.message || String(error),
        });

        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await supabase
            .from("push_subscriptions")
            .update({
              is_active: false,
              updated_at: new Date().toISOString(),
            })
            .eq("id", item.id);
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        sent: results.filter((item) => item.ok).length,
        total: results.length,
        results,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (error) {
    console.error(error);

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