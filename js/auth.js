import { supabase } from "./supabase.js";

const esc = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const friendlyError = error => {
  const message = error?.message || "حدث خطأ غير متوقع. حاول مرة أخرى.";
  if (/invalid login credentials/i.test(message)) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (/email not confirmed/i.test(message)) return "أكد بريدك الإلكتروني من الرسالة التي أرسلناها إليك أولاً.";
  if (/user already registered/i.test(message)) return "هذا البريد مسجل مسبقاً. انتقل إلى تسجيل الدخول.";
  if (/password should be at least/i.test(message)) return "كلمة المرور أقصر من الحد المطلوب.";
  if (/rate limit/i.test(message)) return "تم إرسال طلبات كثيرة. انتظر قليلاً ثم حاول مجدداً.";
  if (/invalid email/i.test(message)) return "تحقق من صحة البريد الإلكتروني.";
  return message;
};

const recoveryUrl = () => location.origin + location.pathname;
const brand = "<div class='auth-brand'><span class='brand-mark'>M</span><span><strong>MAßNAHME LEARN</strong><small>التعليم للجميع · Bildung für alle</small></span></div>";
const shell = (content, step) =>
  "<section class='auth-shell'><div class='auth-visual'><div class='auth-visual-orbit orbit-a'></div><div class='auth-visual-orbit orbit-b'></div><div class='auth-visual-mark'>M</div><span class='auth-visual-kicker'>LEARN · GROW · SUCCEED</span><h2>رحلتك التعليمية<br><em>تبدأ من هنا.</em></h2><p>مساحة تعليمية تجمع دروسك وتقدّمك وأهدافك في مكان واحد.</p><div class='auth-visual-foot'><span>✦</span> MAßNAHME LEARN <span>·</span> Bildung für alle</div></div><div class='auth-panel'><div class='auth-card'>" + brand + "<div class='auth-step'>" + step + "</div>" + content + "</div></div></section>";

export async function requireStudentSession(host) {
  const { data:{session}, error } = await supabase.auth.getSession();
  if (error) throw error;
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hash.get("type") === "recovery") {
    renderPasswordRecovery(host);
    return await new Promise(() => {});
  }
  if (session?.user) { mountAccount(session.user); return session.user; }
  renderLogin(host);
  return await new Promise(resolve => {
    const listener = supabase.auth.onAuthStateChange((_event, next) => {
      if (next?.user) {
        listener.data.subscription.unsubscribe();
        mountAccount(next.user);
        resolve(next.user);
      }
    });
    window.addEventListener("massnahme-auth-cancel", () => {
      listener.data.subscription.unsubscribe();
      resolve(null);
    }, {once:true});
  });
}

function mountAccount(user) {
  const area = document.querySelector(".top-actions");
  const displayName = user.user_metadata?.full_name || user.email || "طالب";
  if (area) area.innerHTML = "<span class='status-dot'></span><span class='student-email' title='" + esc(user.email) + "'>" + esc(user.email) + "</span><button id='studentSignOut' class='auth-signout'>تسجيل الخروج</button><span class='avatar'>" + esc(displayName.slice(0,1)) + "</span>";
  document.getElementById("studentSignOut")?.addEventListener("click", async () => {
    const button = document.getElementById("studentSignOut");
    if (button) { button.disabled = true; button.textContent = "جارٍ الخروج…"; }
    const { error } = await supabase.auth.signOut();
    if (error) {
      if (button) { button.disabled = false; button.textContent = "تسجيل الخروج"; }
      window.alert(friendlyError(error));
      return;
    }
    location.reload();
  });
}

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("is-error", !!isError);
  element.classList.toggle("is-success", !isError && !!message);
}

function renderLogin(host) {
  const content = "<span class='eyebrow'>STUDENT ACCESS · دخول الطلاب</span><h1>أهلاً بعودتك</h1><p class='auth-subtitle'>سجّل دخولك وتابع رحلتك التعليمية من حيث توقفت.</p><form id='loginForm' class='auth-form' novalidate><label for='loginEmail'>البريد الإلكتروني</label><div class='auth-input-wrap'><span>✉</span><input id='loginEmail' type='email' autocomplete='email' required placeholder='name@example.com'></div><label for='loginPassword'>كلمة المرور</label><div class='auth-input-wrap'><span>⌑</span><input id='loginPassword' type='password' autocomplete='current-password' required placeholder='أدخل كلمة المرور'><button class='auth-eye' type='button' data-toggle-password='loginPassword' aria-label='إظهار كلمة المرور'>◉</button></div><div class='auth-form-meta'><span>حسابك محفوظ وآمن</span><button type='button' class='auth-text-link' id='goForgot'>نسيت كلمة المرور؟</button></div><button class='auth-submit' id='loginSubmit' type='submit'>تسجيل الدخول <span>←</span></button></form><p class='auth-message' id='loginMessage' role='status' aria-live='polite'></p><div class='auth-switch'>ليس لديك حساب بعد؟ <button type='button' id='goSignup'>أنشئ حساباً جديداً</button></div><p class='auth-note'>باستخدامك المنصة، أنت تحافظ على خصوصية حسابك وتقدمك الدراسي.</p>";
  host.innerHTML = shell(content, "01 / تسجيل الدخول");
  const form = document.getElementById("loginForm");
  const button = document.getElementById("loginSubmit");
  const message = document.getElementById("loginMessage");
  document.getElementById("goSignup").onclick = () => renderSignup(host);
  document.getElementById("goForgot").onclick = () => renderForgot(host);
  bindPasswordToggles(host);
  form.onsubmit = async event => {
    event.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    if (!email || !password) { showMessage(message, "أدخل البريد الإلكتروني وكلمة المرور للمتابعة.", true); return; }
    button.disabled = true;
    button.innerHTML = "جارٍ التحقق من بياناتك…";
    showMessage(message, "");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({email, password});
      if (error) { showMessage(message, friendlyError(error), true); return; }
      if (data.session) location.reload();
    } catch (error) { showMessage(message, friendlyError(error), true); }
    finally { button.disabled = false; button.innerHTML = "تسجيل الدخول <span>←</span>"; }
  };
}

function renderSignup(host) {
  const content = "<span class='eyebrow'>CREATE YOUR ACCOUNT · حساب جديد</span><h1>أنشئ حسابك الآن</h1><p class='auth-subtitle'>خطوة واحدة تفصلك عن حفظ تقدمك والوصول إلى دروسك من أي جهاز.</p><form id='signupForm' class='auth-form' novalidate><label for='signupName'>الاسم الكامل</label><div class='auth-input-wrap'><span>♙</span><input id='signupName' type='text' autocomplete='name' required maxlength='80' placeholder='اكتب اسمك الكامل'></div><label for='signupEmail'>البريد الإلكتروني</label><div class='auth-input-wrap'><span>✉</span><input id='signupEmail' type='email' autocomplete='email' required placeholder='name@example.com'></div><label>رقم الهاتف</label><div class='auth-phone-row'><select id='signupCountryCode' aria-label='رمز الدولة'><option value='+49' selected>🇩🇪 +49</option><option value='+44'>🇬🇧 +44</option><option value='+1'>🇺🇸 +1</option><option value='+33'>🇫🇷 +33</option><option value='+31'>🇳🇱 +31</option><option value='+32'>🇧🇪 +32</option><option value='+43'>🇦🇹 +43</option><option value='+41'>🇨🇭 +41</option><option value='+46'>🇸🇪 +46</option><option value='+47'>🇳🇴 +47</option><option value='+45'>🇩🇰 +45</option><option value='+90'>🇹🇷 +90</option><option value='+963'>🇸🇾 +963</option><option value='+962'>🇯🇴 +962</option><option value='+20'>🇪🇬 +20</option><option value='+971'>🇦🇪 +971</option><option value='+966'>🇸🇦 +966</option></select><div class='auth-input-wrap'><span>☎</span><input id='signupPhone' type='tel' inputmode='tel' autocomplete='tel-national' required maxlength='18' placeholder='رقم الهاتف'></div></div><small class='auth-field-hint'>اختر رمز الدولة ثم أدخل رقمك دون رمز الدولة أو الصفر الأول.</small><label for='signupPassword'>كلمة المرور</label><div class='auth-input-wrap'><span>⌑</span><input id='signupPassword' type='password' autocomplete='new-password' required minlength='8' placeholder='8 أحرف على الأقل'><button class='auth-eye' type='button' data-toggle-password='signupPassword' aria-label='إظهار كلمة المرور'>◉</button></div><div class='auth-password-strength' id='signupPasswordStrength' aria-live='polite'><div class='auth-strength-track'><span></span></div><small>قوة كلمة المرور: ابدأ بإدخال كلمة مرور</small></div><label for='signupConfirm'>تأكيد كلمة المرور</label><div class='auth-input-wrap'><span>⌑</span><input id='signupConfirm' type='password' autocomplete='new-password' required minlength='8' placeholder='أعد كتابة كلمة المرور'><button class='auth-eye' type='button' data-toggle-password='signupConfirm' aria-label='إظهار كلمة المرور'>◉</button></div><button class='auth-submit' id='signupSubmit' type='submit'>إنشاء الحساب <span>←</span></button></form><p class='auth-message' id='signupMessage' role='status' aria-live='polite'></p><div class='auth-switch'>لديك حساب بالفعل؟ <button type='button' id='goLogin'>سجّل الدخول</button></div><p class='auth-note'>سنستخدم بريدك لتأكيد الحساب، ورقم الهاتف لحفظ بيانات التواصل في ملفك الشخصي.</p>";
  host.innerHTML = shell(content, "02 / إنشاء حساب جديد");
  const form = document.getElementById("signupForm");
  const button = document.getElementById("signupSubmit");
  const message = document.getElementById("signupMessage");
  document.getElementById("goLogin").onclick = () => renderLogin(host);
  bindPasswordToggles(host);
  const passwordField = document.getElementById("signupPassword");
  const strengthBox = document.getElementById("signupPasswordStrength");
  passwordField.addEventListener("input", () => {
    const value = passwordField.value;
    const checks = [value.length >= 8, /[a-z]/.test(value) && /[A-Z]/.test(value), /\\d/.test(value), /[^A-Za-z0-9]/.test(value)];
    const score = checks.filter(Boolean).length;
    const labels = ["ضعيفة جداً","ضعيفة","متوسطة","جيدة","قوية"];
    strengthBox.dataset.level = String(score);
    strengthBox.querySelector(".auth-strength-track span").style.width = (score * 25) + "%";
    strengthBox.querySelector("small").textContent = value ? "قوة كلمة المرور: " + labels[score] : "قوة كلمة المرور: ابدأ بإدخال كلمة مرور";
  });
  form.onsubmit = async event => {
    event.preventDefault();
    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim().toLowerCase();
    const countryCode = document.getElementById("signupCountryCode").value;
    let phone = document.getElementById("signupPhone").value.replace(/[^\d]/g, "");
    const password = document.getElementById("signupPassword").value;
    const confirm = document.getElementById("signupConfirm").value;
    if (!name || !email || !phone || !password || !confirm) { showMessage(message, "يرجى تعبئة جميع الحقول المطلوبة.", true); return; }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email)) { showMessage(message, "أدخل بريداً إلكترونياً صحيحاً.", true); document.getElementById("signupEmail").focus(); return; }
    if (phone.startsWith("0")) phone = phone.replace(/^0+/, "");
    if (phone.length < 6 || phone.length > 15) { showMessage(message, "تحقق من رقم الهاتف؛ يجب أن يكون بين 6 و15 رقماً.", true); return; }
    if (password.length < 8) { showMessage(message, "اجعل كلمة المرور 8 أحرف على الأقل.", true); document.getElementById("signupPassword").focus(); return; }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\\d/.test(password)) { showMessage(message, "لأمان حسابك، استخدم حرفاً كبيراً وحرفاً صغيراً ورقماً على الأقل.", true); document.getElementById("signupPassword").focus(); return; }
    if (password !== confirm) { showMessage(message, "كلمتا المرور غير متطابقتين.", true); return; }
    button.disabled = true;
    button.textContent = "جارٍ إنشاء حسابك…";
    showMessage(message, "");
    const internationalPhone = countryCode + phone;
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {full_name:name, phone_number:internationalPhone, phone_country_code:countryCode},
          emailRedirectTo: recoveryUrl()
        }
      });
      if (error) { showMessage(message, friendlyError(error), true); return; }
      if (data.session) {
        location.reload();
        return;
      }
      showMessage(message, "تم إرسال طلب إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني، ثم سجّل الدخول.");
      form.reset();
    } catch (error) { showMessage(message, friendlyError(error), true); }
    finally { button.disabled = false; button.innerHTML = "إنشاء الحساب <span>←</span>"; }
  };
}

function renderForgot(host) {
  const content = "<span class='eyebrow'>ACCOUNT RECOVERY · استعادة الحساب</span><h1>استعادة كلمة المرور</h1><p class='auth-subtitle'>أدخل البريد الإلكتروني المرتبط بحسابك، وسنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور.</p><form id='forgotForm' class='auth-form' novalidate><label for='forgotEmail'>البريد الإلكتروني</label><div class='auth-input-wrap'><span>✉</span><input id='forgotEmail' type='email' autocomplete='email' required placeholder='name@example.com'></div><button class='auth-submit' id='forgotSubmit' type='submit'>إرسال رابط الاستعادة <span>←</span></button></form><p class='auth-message' id='forgotMessage' role='status' aria-live='polite'></p><div class='auth-switch'><button type='button' id='backToLogin'>← العودة إلى تسجيل الدخول</button></div><p class='auth-note'>إذا لم تصلك الرسالة، تحقق من مجلد البريد غير المرغوب فيه.</p>";
  host.innerHTML = shell(content, "03 / نسيت كلمة المرور");
  const form = document.getElementById("forgotForm");
  const button = document.getElementById("forgotSubmit");
  const message = document.getElementById("forgotMessage");
  document.getElementById("backToLogin").onclick = () => renderLogin(host);
  form.onsubmit = async event => {
    event.preventDefault();
    const email = document.getElementById("forgotEmail").value.trim();
    if (!email) { showMessage(message, "أدخل بريدك الإلكتروني أولاً.", true); return; }
    button.disabled = true;
    button.textContent = "جارٍ إرسال الرابط…";
    showMessage(message, "");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {redirectTo:recoveryUrl()});
      if (error) showMessage(message, friendlyError(error), true);
      else showMessage(message, "إذا كان البريد مسجلاً، ستصلك رسالة تتضمن رابط إعادة تعيين كلمة المرور.");
    } catch (error) { showMessage(message, friendlyError(error), true); }
    finally { button.disabled = false; button.innerHTML = "إرسال رابط الاستعادة <span>←</span>"; }
  };
}

function renderPasswordRecovery(host) {
  const content = "<span class='eyebrow'>SECURE PASSWORD RESET · كلمة مرور جديدة</span><h1>اختر كلمة مرور جديدة</h1><p class='auth-subtitle'>أدخل كلمة مرور قوية، ثم أكدها لحماية حسابك.</p><form id='recoveryForm' class='auth-form' novalidate><label for='recoveryPassword'>كلمة المرور الجديدة</label><div class='auth-input-wrap'><span>⌑</span><input id='recoveryPassword' type='password' autocomplete='new-password' required minlength='8' placeholder='8 أحرف على الأقل'></div><label for='recoveryConfirm'>تأكيد كلمة المرور</label><div class='auth-input-wrap'><span>⌑</span><input id='recoveryConfirm' type='password' autocomplete='new-password' required minlength='8' placeholder='أعد كتابة كلمة المرور'></div><button class='auth-submit' id='recoverySubmit' type='submit'>حفظ كلمة المرور <span>←</span></button></form><p class='auth-message' id='recoveryMessage' role='status' aria-live='polite'></p><p class='auth-note'>بعد الحفظ ستتمكن من الدخول إلى حسابك بكلمة المرور الجديدة.</p>";
  host.innerHTML = shell(content, "إعادة تعيين كلمة المرور");
  const form = document.getElementById("recoveryForm");
  const button = document.getElementById("recoverySubmit");
  const message = document.getElementById("recoveryMessage");
  form.onsubmit = async event => {
    event.preventDefault();
    const password = document.getElementById("recoveryPassword").value;
    const confirm = document.getElementById("recoveryConfirm").value;
    if (password.length < 8) { showMessage(message, "كلمة المرور يجب أن تكون 8 أحرف على الأقل.", true); return; }
    if (password !== confirm) { showMessage(message, "كلمتا المرور غير متطابقتين.", true); return; }
    button.disabled = true;
    button.textContent = "جارٍ حفظ كلمة المرور…";
    try {
      const { error } = await supabase.auth.updateUser({password});
      if (error) { showMessage(message, friendlyError(error), true); return; }
      showMessage(message, "تم تحديث كلمة المرور بنجاح. جارٍ فتح حسابك…");
      history.replaceState(null, "", location.pathname + location.search);
      setTimeout(() => location.reload(), 900);
    } catch (error) { showMessage(message, friendlyError(error), true); }
    finally { button.disabled = false; button.innerHTML = "حفظ كلمة المرور <span>←</span>"; }
  };
}

function bindPasswordToggles(root) {
  root.querySelectorAll("[data-toggle-password]").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.togglePassword);
      if (!input) return;
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-label", visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور");
      button.textContent = visible ? "◎" : "◉";
    });
  });
}
