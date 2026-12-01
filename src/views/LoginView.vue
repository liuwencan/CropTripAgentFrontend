<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, CircleCheck, Clock, Lock, MapLocation, OfficeBuilding, User } from '@element-plus/icons-vue'
import TravelBrand from '@/components/TravelBrand.vue'
import { authApi } from '@/api/authApi'
import { useAuthStore } from '@/store/auth'
import { getErrorMessage } from '@/utils/errors'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const mode = ref<'login' | 'register'>('login')
const form = reactive({ username: '', password: '', confirmPassword: '' })
const error = ref('')
const registering = ref(false)
const busy = computed(() => auth.loading || registering.value)

function changeMode(nextMode: 'login' | 'register') {
  if (busy.value) return
  mode.value = nextMode
  error.value = ''
}

async function submit() {
  if (busy.value) return
  error.value = ''
  if (mode.value === 'login') {
    if (!form.username || !form.password) { error.value = '请输入账号和密码'; return }
    try {
      await auth.login({ username: form.username, password: form.password })
      ElMessage.success('登录成功')
      router.push(String(route.query.redirect || '/workspace'))
    } catch (err) {
      error.value = getErrorMessage(err, '登录失败，请检查账号信息')
    }
    return
  }

  const username = form.username.trim().toLowerCase()
  if (!/^[a-z0-9_]{3,32}$/.test(username)) { error.value = '账号需为 3–32 位字母、数字或下划线'; return }
  if (form.password.length < 8 || form.password.length > 64 || new TextEncoder().encode(form.password).length > 72) { error.value = '密码需为 8–64 个字符，且 UTF-8 编码不超过 72 字节'; return }
  if (form.password !== form.confirmPassword) { error.value = '两次输入的密码不一致'; return }

  registering.value = true
  try {
    const user = await authApi.register({ username, password: form.password })
    form.username = user.username
    form.password = ''
    form.confirmPassword = ''
    mode.value = 'login'
    ElMessage.success('注册成功，请登录')
  } catch (err) {
    error.value = getErrorMessage(err, '注册失败，请稍后重试')
  } finally {
    registering.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <div class="login-layout">
      <section class="product-panel" aria-labelledby="product-title">
        <div class="product-brand">
          <TravelBrand />
          <span class="brand-status" aria-label="服务正常"><i />服务正常</span>
        </div>

        <h1 id="product-title">全流程智能自洽出差<br />重塑企业极致差旅体验</h1>

        <div class="journey-preview" aria-label="行程预览：北京至上海，预计 14:25 出发">
          <div class="preview-heading"><span class="live-dot" />实时行程</div>
          <div class="journey-card">
            <div class="journey-topline">
              <span class="trip-tag">差旅行程</span>
              <span>北京 PEK</span>
              <span class="trip-date">今天</span>
              <span>上海 SHA</span>
            </div>
            <div class="journey-route" aria-hidden="true">
              <span class="route-point origin" />
              <span class="route-dash" />
              <span class="route-stop"><Clock :size="14" /> 预计 14:25 出发</span>
              <span class="route-dash" />
              <span class="route-point destination" />
            </div>
            <div class="journey-bottomline"><span>行程已安排</span><span>航班与住宿建议已就绪</span><span>约 2 小时 20 分</span></div>
          </div>
        </div>

        <ul class="product-benefits">
          <li>
            <span class="benefit-icon"><MapLocation :size="17" /></span>
            <strong>航线智能联运</strong>
            <p>从出发到抵达，合理安排每一段行程。</p>
          </li>
          <li>
            <span class="benefit-icon"><OfficeBuilding :size="17" /></span>
            <strong>差旅酒店优选</strong>
            <p>结合企业标准，快速找到合适住宿。</p>
          </li>
          <li>
            <span class="benefit-icon"><CircleCheck :size="17" /></span>
            <strong>全程合规规划</strong>
            <p>行程建议贴合企业差旅规范。</p>
          </li>
        </ul>
      </section>

      <section class="auth-panel" aria-label="账号登录与注册">
        <div class="auth-card">
          <div class="auth-mode" role="group" aria-label="账号操作">
            <button type="button" :aria-pressed="mode === 'login'" :disabled="busy" :class="{ active: mode === 'login' }" @click="changeMode('login')">登录</button>
            <button type="button" :aria-pressed="mode === 'register'" :disabled="busy" :class="{ active: mode === 'register' }" @click="changeMode('register')">注册</button>
          </div>

          <h2>{{ mode === 'login' ? '账号登录' : '注册新账号' }}</h2>
          <el-form label-position="top" @submit.prevent="submit">
            <el-form-item label="账号">
              <el-input v-model="form.username" size="large" aria-label="企业账号" placeholder="企业账号" :prefix-icon="User" autocomplete="username" />
            </el-form-item>
            <el-form-item :label="mode === 'login' ? '密码' : '设置密码'">
              <el-input v-model="form.password" size="large" type="password" aria-label="密码" show-password :placeholder="mode === 'login' ? '请输入登录密码' : '请设置 8 位以上登录密码'" :prefix-icon="Lock" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" />
            </el-form-item>
            <el-form-item v-if="mode === 'register'" label="确认密码">
              <el-input v-model="form.confirmPassword" size="large" type="password" aria-label="确认密码" show-password placeholder="请再次输入密码确认" :prefix-icon="Lock" autocomplete="new-password" @keyup.enter="submit" />
            </el-form-item>
            <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" class="login-error" />
            <el-button native-type="submit" size="large" type="primary" :loading="busy" class="login-button">
              {{ mode === 'login' ? '立即登录' : '立即注册' }}
              <ArrowRight class="submit-arrow" :size="17" />
            </el-button>
          </el-form>
          <p class="terms-note">登录即代表您已阅读并同意《企业商旅服务协议》与《隐私保护权责》</p>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.login-page {
  display: grid;
  min-height: 100dvh;
  place-items: center;
  padding: clamp(24px, 5vh, 56px) 24px;
  background: radial-gradient(ellipse at 12% 8%, #d9f6f3 0, transparent 34%), #f4f7fa;
}

.login-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(340px, .92fr);
  align-items: stretch;
  gap: 24px;
  width: min(1440px, calc(100vw - 48px));
}

.product-panel,
.auth-panel {
  min-width: 0;
  min-height: clamp(480px, 64vh, 680px);
  border: 1px solid rgb(255 255 255 / 88%);
  border-radius: 12px;
  box-shadow: 0 16px 38px rgb(24 43 60 / 8%), 0 2px 5px rgb(24 43 60 / 3%);
}

.product-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: clamp(26px, 4vw, 46px);
  background-color: #fbfdfd;
  background-image: radial-gradient(#e6efef 0.8px, transparent 0.8px);
  background-position: 0 0;
  background-size: 14px 14px;
}

.product-panel::before {
  position: absolute;
  z-index: 0;
  pointer-events: none;
  content: "";
  inset: 0;
  background: linear-gradient(135deg, rgb(248 253 252 / 92%), rgb(255 255 255 / 84%));
}

.product-panel > * { position: relative; z-index: 1; }
.product-brand { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.product-brand :deep(.travel-mark) { width: 34px; height: 34px; }
.product-brand :deep(.travel-brand) { gap: 8px; }
.product-brand :deep(.brand-name) { font-size: 14px; }
.product-brand :deep(.brand-subtitle) { display: none; }
.brand-status { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border-radius: 999px; background: #e9f8f4; color: #087764; font-size: 10px; white-space: nowrap; }
.brand-status i, .live-dot { width: 7px; height: 7px; border-radius: 50%; background: #0b987c; }
.product-panel h1 { margin: 24px 0 22px; color: #10273b; font-size: clamp(25px, 2.55vw, 34px); font-weight: 700; line-height: 1.42; }

.journey-preview { padding: 17px; border: 1px solid #e7edef; border-radius: 9px; background: rgb(255 255 255 / 94%); box-shadow: 0 2px 7px rgb(24 43 60 / 3%); }
.preview-heading { display: flex; align-items: center; gap: 8px; padding-bottom: 13px; border-bottom: 1px solid #edf1f2; color: #26394b; font-size: 11px; font-weight: 650; }
.live-dot { width: 6px; height: 6px; }
.journey-card { margin-top: 12px; padding: 13px 14px 11px; border: 1px solid #edf0f2; border-radius: 7px; background: #f8fafb; }
.journey-topline, .journey-bottomline { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #6f7c88; font-size: 9px; }
.trip-tag { padding: 4px 6px; border-radius: 3px; background: #e7f5f2; color: #087764; font-weight: 650; white-space: nowrap; }
.trip-date { color: #9ba4ac; }
.journey-route { display: flex; align-items: center; gap: 8px; min-height: 43px; color: #078b79; }
.route-point { width: 7px; height: 7px; flex: 0 0 auto; border-radius: 50%; background: #078b79; }
.route-point.destination { background: #37b7c0; }
.route-dash { height: 0; flex: 1; border-top: 2px dashed #39a99d; }
.route-stop { display: flex; align-items: center; gap: 5px; padding: 5px 8px; border: 1px solid #dcefeb; border-radius: 999px; background: #fff; color: #087764; font-size: 9px; font-weight: 600; white-space: nowrap; }
.journey-bottomline { padding-top: 7px; border-top: 1px solid #edf1f2; font-size: 8px; }
.journey-bottomline span:nth-child(2) { color: #0d8b79; }

.product-benefits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding: 0; margin: auto 0 0; list-style: none; }
.product-benefits li { min-width: 0; min-height: 92px; padding: 12px; border: 1px solid #e8edef; border-radius: 8px; background: rgb(247 250 250 / 91%); }
.benefit-icon { display: grid; width: 25px; height: 25px; margin-bottom: 7px; place-items: center; border-radius: 6px; background: #e6f5f2; color: #07816e; }
.product-benefits strong { display: block; overflow: hidden; color: #344b59; font-size: 10px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.product-benefits p { margin: 6px 0 0; color: #78868e; font-size: 9px; line-height: 1.65; }

.auth-panel { display: grid; place-items: center; padding: clamp(28px, 4vw, 48px); background: #fff; }
.auth-card { width: min(100%, 460px); }
.auth-mode { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; margin-bottom: 22px; border-radius: 8px; background: #f0f2f4; }
.auth-mode button { min-height: 32px; border: 0; border-radius: 5px; background: transparent; color: #606b72; font-size: 12px; font-weight: 600; cursor: pointer; transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease; }
.auth-mode button.active { background: #fff; color: #132a3e; box-shadow: 0 1px 4px rgb(15 35 49 / 11%); }
.auth-mode button:disabled { cursor: not-allowed; opacity: .65; }
.auth-card h2 { margin: 0 0 14px; color: #132a3e; font-size: 18px; font-weight: 700; }
.auth-card :deep(.el-form-item) { margin-bottom: 14px; }
.auth-card :deep(.el-form-item__label) { margin-bottom: 5px; padding: 0; color: #33424d; font-size: 11px; font-weight: 600; line-height: 1.5; }
.auth-card :deep(.el-input__wrapper) { min-height: 39px; border-radius: 6px; background: #f4f6f8; box-shadow: none; }
.auth-card :deep(.el-input__wrapper.is-focus) { box-shadow: 0 0 0 1px #0b927a inset; }
.auth-card :deep(.el-input__inner) { color: #263744; font-size: 12px; }
.auth-card :deep(.el-input__prefix-inner), .auth-card :deep(.el-input__suffix-inner) { color: #7c8991; }
.login-error { margin: 3px 0 13px; }
.login-button { width: 100%; height: 40px; margin-top: 2px; border: 0; border-radius: 7px; background: linear-gradient(100deg, #087d6c, #006b5c); box-shadow: 0 3px 7px rgb(0 101 85 / 19%); font-size: 12px; font-weight: 650; }
.login-button:hover { background: #006957; }
.submit-arrow { margin-left: 7px; }
.terms-note { margin: 16px 0 0; color: #818b91; font-size: 10px; line-height: 1.7; text-align: center; }

@media (max-width: 760px) {
  .login-page { min-height: 100dvh; padding: 20px 16px; }
  .login-layout { grid-template-columns: minmax(0, 1fr); width: min(440px, 100%); }
  .product-panel { min-height: 0; padding: 20px; }
  .product-panel h1 { margin: 17px 0 0; font-size: 23px; }
  .journey-preview, .product-benefits { display: none; }
  .auth-panel { min-height: 420px; padding: 28px 22px; }
}

@media (max-width: 380px) {
  .login-page { padding: 14px 12px; }
  .auth-panel { padding: 24px 18px; }
  .product-panel h1 { font-size: 21px; }
}

@media (prefers-reduced-motion: reduce) {
  .auth-mode button { transition: none; }
}
</style>
