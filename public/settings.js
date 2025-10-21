'use strict';

(function () {
  let services = [];
  let editingServiceId = null;
  let draggedElement = null;

  // DOM 元素
  const serviceList = document.getElementById('serviceList');
  const addServiceBtn = document.getElementById('addServiceBtn');
  const addServiceForm = document.getElementById('addServiceForm');
  const cancelAddBtn = document.getElementById('cancelAddBtn');
  const saveServiceBtn = document.getElementById('saveServiceBtn');
  const serviceName = document.getElementById('serviceName');
  const serviceType = document.getElementById('serviceType');
  const serviceValue = document.getElementById('serviceValue');
  const customFunction = document.getElementById('customFunction');
  const serviceValueLabel = document.getElementById('serviceValueLabel');
  const codeModal = document.getElementById('codeModal');
  const closeModal = document.getElementById('closeModal');
  const codeContent = document.getElementById('codeContent');
  const copyBtn = document.getElementById('copyBtn');

  // 初始化
  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    await loadServices();
    setupEventListeners();
  }

  // 设置事件监听器
  function setupEventListeners() {
    addServiceBtn.addEventListener('click', showAddForm);
    cancelAddBtn.addEventListener('click', hideAddForm);
    saveServiceBtn.addEventListener('click', saveService);
    
    // 表单字段验证
    serviceName.addEventListener('input', validateForm);
    serviceValue.addEventListener('input', validateForm);
    customFunction.addEventListener('input', validateForm);
    serviceType.addEventListener('change', updateValuePlaceholder);
    
    // 模态框事件监听
    closeModal.addEventListener('click', hideCodeModal);
    copyBtn.addEventListener('click', copyFunctionCode);
    
    // 点击模态框背景关闭
    codeModal.addEventListener('click', (e) => {
      if (e.target === codeModal) {
        hideCodeModal();
      }
    });
    
    // ESC键关闭模态框
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && codeModal.style.display === 'block') {
        hideCodeModal();
      }
    });
  }

  // 获取服务类型显示标签
  function getServiceTypeLabel(type) {
    switch(type) {
      case 'http':
        return 'HTTP';
      case 'https':
        return 'HTTPS';
      case 'custom':
        return '自定义';
      case 'normal': // 向后兼容
        return 'HTTP';
      default:
        return 'HTTP';
    }
  }

  // 加载服务列表
  async function loadServices() {
    try {
      services = await window.ServiceManager.getServices();
      renderServiceList();
    } catch (error) {
      console.error('加载服务列表失败:', error);
      showToast('加载服务列表失败', 'error');
    }
  }

  // 渲染服务列表
  function renderServiceList() {
    if (services.length === 0) {
      serviceList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📝</div>
          <p>暂无服务配置</p>
          <p style="font-size: 12px; margin-top: 8px;">点击"添加服务"开始配置</p>
        </div>
      `;
      return;
    }

    serviceList.innerHTML = services.map(service => `
      <div class="service-item ${service.isDefault ? 'default' : ''}" 
           data-service-id="${service.id}"
           draggable="true">
        <span class="drag-handle">⋮⋮</span>
        <div class="service-info">
          <div class="service-name">
            ${escapeHtml(service.name)}
            <span class="service-type ${service.type}">${getServiceTypeLabel(service.type)}</span>
            ${service.isDefault ? '<span class="default-badge">默认</span>' : ''}
          </div>
          <div class="service-value ${service.type === 'custom' ? 'custom-function-display' : ''}"
               ${service.type === 'custom' ? `data-function-code="${escapeHtml(service.value)}"` : ''}>
            ${service.type === 'custom' ? '自定义函数' : escapeHtml(service.value)}
          </div>
        </div>
        <div class="service-actions">
          ${!service.isDefault ? `<button class="btn btn-success set-default-btn" data-service-id="${service.id}">设为默认</button>` : ''}
          <button class="btn btn-warning edit-btn" data-service-id="${service.id}">编辑</button>
          <button class="btn btn-danger delete-btn" data-service-id="${service.id}">删除</button>
        </div>
      </div>
    `).join('');

    setupDragAndDrop();
    setupActionButtons();
    setupCustomFunctionDisplay();
  }

  // 设置操作按钮事件监听器
  function setupActionButtons() {
    // 设为默认按钮
    const setDefaultBtns = serviceList.querySelectorAll('.set-default-btn');
    setDefaultBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const serviceId = e.target.dataset.serviceId;
        setDefaultService(serviceId);
      });
    });

    // 编辑按钮
    const editBtns = serviceList.querySelectorAll('.edit-btn');
    editBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const serviceId = e.target.dataset.serviceId;
        editService(serviceId);
      });
    });

    // 删除按钮
    const deleteBtns = serviceList.querySelectorAll('.delete-btn');
    deleteBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const serviceId = e.target.dataset.serviceId;
        deleteService(serviceId);
      });
    });
  }

  // 设置拖拽功能
  function setupDragAndDrop() {
    const items = serviceList.querySelectorAll('.service-item');
    
    items.forEach(item => {
      item.addEventListener('dragstart', handleDragStart);
      item.addEventListener('dragover', handleDragOver);
      item.addEventListener('drop', handleDrop);
      item.addEventListener('dragend', handleDragEnd);
    });
  }

  function handleDragStart(e) {
    draggedElement = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.target.outerHTML);
  }

  function handleDragOver(e) {
    if (e.preventDefault) {
      e.preventDefault();
    }
    e.dataTransfer.dropEffect = 'move';
    return false;
  }

  function handleDrop(e) {
    if (e.stopPropagation) {
      e.stopPropagation();
    }

    if (draggedElement !== e.target) {
      const draggedId = draggedElement.dataset.serviceId;
      const targetId = e.target.closest('.service-item').dataset.serviceId;
      
      reorderServices(draggedId, targetId);
    }
    return false;
  }

  function handleDragEnd(e) {
    e.target.classList.remove('dragging');
    draggedElement = null;
  }

  // 重新排序服务
  async function reorderServices(draggedId, targetId) {
    const draggedIndex = services.findIndex(s => s.id === draggedId);
    const targetIndex = services.findIndex(s => s.id === targetId);
    
    if (draggedIndex === -1 || targetIndex === -1) return;
    
    // 重新排列数组
    const [draggedService] = services.splice(draggedIndex, 1);
    services.splice(targetIndex, 0, draggedService);
    
    // 更新order字段
    services.forEach((service, index) => {
      service.order = index;
    });
    
    try {
      await window.ServiceManager.saveServices(services);
      renderServiceList();
      showToast('服务顺序已更新');
    } catch (error) {
      console.error('更新服务顺序失败:', error);
      showToast('更新服务顺序失败', 'error');
      await loadServices(); // 重新加载
    }
  }

  // 显示添加表单
  function showAddForm() {
    editingServiceId = null;
    clearForm();
    addServiceForm.style.display = 'block';
    serviceName.focus();
    addServiceBtn.style.display = 'none';
  }

  // 隐藏添加表单
  function hideAddForm() {
    addServiceForm.style.display = 'none';
    addServiceBtn.style.display = 'inline-flex';
    clearForm();
  }

  // 清空表单
  function clearForm() {
    serviceName.value = '';
    serviceValue.value = '';
    customFunction.value = '';
    serviceType.value = 'http';
    updateValuePlaceholder();
    validateForm();
  }

  // 更新值输入框的显示
  function updateValuePlaceholder() {
    const type = serviceType.value;
    if (type === 'http' || type === 'https') {
      serviceValue.style.display = 'block';
      customFunction.style.display = 'none';
      serviceValueLabel.textContent = '服务值';
      serviceValue.placeholder = '例如：/#/overview/ 或 :8080/admin';
    } else {
      serviceValue.style.display = 'none';
      customFunction.style.display = 'block';
      serviceValueLabel.textContent = '自定义js函数';
      customFunction.placeholder = `// 新的自定义函数格式 - 更安全、更简单
// 函数参数：
// - ip: 处理后的IP地址字符串
// - tools: 工具函数对象，包含 tools.buildUrl() 等方法
// - currentInfo: 当前标签页信息对象
//
// 必须返回包含 url 和 newTab 字段的对象

function customService(ip, tools, currentInfo) {
    // 示例1：构建管理后台URL
    const adminUrl = tools.buildUrl({ ip: ip, path: "/admin" });
    
    return {
        url: adminUrl,
        newTab: true  // 在新标签页打开
    };
}

// 示例2：当前页面主机名替换（保持路径和参数）
function customService(ip, tools, currentInfo) {
    const newUrl = currentInfo.protocol + "//" + ip + 
                  (currentInfo.port ? ":" + currentInfo.port : "") +
                  currentInfo.pathname + currentInfo.search + currentInfo.hash;
    
    return {
        url: newUrl,
        newTab: false  // 在当前标签页替换
    };
}

// 示例3：动态端口服务
function customService(ip, tools, currentInfo) {
    const port = ip.endsWith('.124') ? 8080 : 9090;
    
    return {
        url: tools.buildUrl({ 
            protocol: "https", 
            ip: ip, 
            port: port, 
            path: "/dashboard" 
        }),
        newTab: true
    };
}`;
    }
  }

  // 验证自定义代码
  function validateCustomCode(code) {
    try {
      // 基础验证
      if (!code || code.trim() === '') {
        return { valid: false, message: "请输入自定义函数代码" };
      }
      
      // 检查是否包含函数定义
      if (!code.includes('function customService')) {
        return { valid: false, message: "代码必须包含 'function customService(ip, tools, currentInfo)' 函数定义" };
      }
      
      // 检查是否包含return语句
      if (!code.includes('return')) {
        return { valid: false, message: "函数必须包含return语句，返回包含url和newTab字段的对象" };
      }
      
      // 检查基本的括号匹配
      const openBraces = (code.match(/\{/g) || []).length;
      const closeBraces = (code.match(/\}/g) || []).length;
      if (openBraces !== closeBraces) {
        return { valid: false, message: "语法错误: 大括号不匹配" };
      }
      
      // 检查基本的圆括号匹配
      const openParens = (code.match(/\(/g) || []).length;
      const closeParens = (code.match(/\)/g) || []).length;
      if (openParens !== closeParens) {
        return { valid: false, message: "语法错误: 圆括号不匹配" };
      }
      
      // 检查是否包含必要的结构
      const functionPattern = /function\s+customService\s*\(\s*ip\s*,\s*tools\s*,\s*currentInfo\s*\)/;
      if (!functionPattern.test(code.replace(/\s+/g, ' '))) {
        return { valid: false, message: "函数签名不正确，应为: function customService(ip, tools, currentInfo)" };
      }
      
      return { valid: true, message: "代码验证通过" };
    } catch (error) {
      return { valid: false, message: "验证错误: " + error.message };
    }
  }

  // 验证表单
  function validateForm() {
    const type = serviceType.value;
    const nameValid = serviceName.value.trim() !== '';
    let valueValid = false;
    
    if (type === 'http' || type === 'https') {
      valueValid = serviceValue.value.trim() !== '';
    } else {
      const code = customFunction.value.trim();
      if (code !== '') {
        const validation = validateCustomCode(code);
        valueValid = validation.valid;
        
        if (!validation.valid) {
          console.warn('自定义代码验证失败:', validation.message);
        }
      }
    }
    
    const isValid = nameValid && valueValid;
    saveServiceBtn.disabled = !isValid;
  }

  // 保存服务
  async function saveService() {
    const name = serviceName.value.trim();
    const type = serviceType.value;
    let value;
    
    if (type === 'http' || type === 'https') {
      value = serviceValue.value.trim();
    } else {
      value = customFunction.value.trim();
    }

    if (!name || !value) {
      showToast('请填写完整的服务信息', 'error');
      return;
    }

    // 对于自定义服务，进行额外验证
    if (type === 'custom') {
      const validation = validateCustomCode(value);
      if (!validation.valid) {
        showToast(`自定义代码验证失败: ${validation.message}`, 'error');
        return;
      }
    }

    // 验证服务数据
    const serviceData = { name, value, type };
    const errors = window.ServiceManager.validateService(serviceData);
    if (errors.length > 0) {
      showToast(errors[0], 'error');
      return;
    }

    try {
      if (editingServiceId) {
        // 编辑现有服务
        await window.ServiceManager.updateService(editingServiceId, serviceData);
        showToast('服务已更新');
      } else {
        // 添加新服务
        await window.ServiceManager.addService(serviceData);
        showToast('服务已添加');
      }
      
      await loadServices();
      hideAddForm();
    } catch (error) {
      console.error('保存服务失败:', error);
      showToast('保存服务失败', 'error');
    }
  }

  // 编辑服务
  async function editService(serviceId) {
    const service = services.find(s => s.id === serviceId);
    if (!service) return;

    editingServiceId = serviceId;
    serviceName.value = service.name;
    serviceType.value = service.type;
    
    if (service.type === 'http' || service.type === 'https' || service.type === 'normal') {
      serviceValue.value = service.value;
    } else {
      customFunction.value = service.value;
    }
    
    updateValuePlaceholder();
    validateForm();
    
    addServiceForm.style.display = 'block';
    addServiceBtn.style.display = 'none';
    serviceName.focus();
  }

  // 删除服务
  async function deleteService(serviceId) {
    const service = services.find(s => s.id === serviceId);
    if (!service) return;

    if (!confirm(`确定要删除服务"${service.name}"吗？`)) {
      return;
    }

    try {
      await window.ServiceManager.deleteService(serviceId);
      await loadServices();
      showToast('服务已删除');
    } catch (error) {
      console.error('删除服务失败:', error);
      showToast('删除服务失败', 'error');
    }
  }

  // 设置默认服务
  async function setDefaultService(serviceId) {
    try {
      await window.ServiceManager.setDefaultService(serviceId);
      await loadServices();
      showToast('默认服务已设置');
    } catch (error) {
      console.error('设置默认服务失败:', error);
      showToast('设置默认服务失败', 'error');
    }
  }

  // 显示提示消息
  function showToast(message, type = 'success') {
    // 移除现有的toast
    const existingToast = document.querySelector('.toast');
    if (existingToast) {
      existingToast.remove();
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    // 3秒后自动移除
    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

  // 设置自定义函数显示点击事件
  function setupCustomFunctionDisplay() {
    const customFunctionElements = serviceList.querySelectorAll('.custom-function-display');
    customFunctionElements.forEach(element => {
      element.addEventListener('click', (e) => {
        const functionCode = e.target.dataset.functionCode;
        if (functionCode) {
          showCodeModal(functionCode);
        }
      });
    });
  }

  // 显示代码模态框
  function showCodeModal(functionCode) {
    codeContent.textContent = functionCode;
    codeModal.style.display = 'block';
    document.body.style.overflow = 'hidden'; // 防止背景滚动
  }

  // 隐藏代码模态框
  function hideCodeModal() {
    codeModal.style.display = 'none';
    document.body.style.overflow = ''; // 恢复背景滚动
  }

  // 复制函数代码
  async function copyFunctionCode() {
    const code = codeContent.textContent;
    try {
      await navigator.clipboard.writeText(code);
      copyBtn.textContent = '已复制';
      setTimeout(() => {
        copyBtn.textContent = '复制';
      }, 2000);
      showToast('代码已复制到剪贴板');
    } catch (error) {
      // 降级处理：使用传统方法复制
      const textArea = document.createElement('textarea');
      textArea.value = code;
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        showToast('代码已复制到剪贴板');
        copyBtn.textContent = '已复制';
        setTimeout(() => {
          copyBtn.textContent = '复制';
        }, 2000);
      } catch (fallbackError) {
        showToast('复制失败，请手动复制', 'error');
      }
      document.body.removeChild(textArea);
    }
  }

  // HTML转义
  function escapeHtml(unsafe) {
    return unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

})();