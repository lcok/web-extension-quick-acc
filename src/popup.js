'use strict';

import './popup.css';
import './serviceManager.js';

(function () {


	const defaultIp = '10.0.81.124';
	const prefixIpCand = [defaultIp, '10.0.81.', '10.0.', '10.', '']

	// 输入的值
	let inputValue = "";

	// 当前选择的服务
	let currentService = null;
	let services = [];
	let radioButtons = [];
	let selectedIndex = 0;

	const createTabBtn = document.getElementById('create-new-tab-btn');
	createTabBtn.addEventListener('click', serviceHandler);

	// 动态生成服务选项
	async function generateServiceOptions() {
		const serviceContainer = document.querySelector('.custom-radio-con');
		serviceContainer.innerHTML = ''; // 清空现有内容

		services = await window.ServiceManager.getServices();
		const defaultService = await window.ServiceManager.getDefaultService();
		currentService = defaultService;

		services.forEach((service, index) => {
			const radioDiv = document.createElement('div');
			radioDiv.className = 'custom-radio';
			if (service.isDefault) {
				radioDiv.classList.add('selected');
			}

			const radioInput = document.createElement('input');
			radioInput.type = 'radio';
			radioInput.className = 'serv';
			radioInput.id = service.id;
			radioInput.name = 'choice';
			radioInput.value = service.value;
			radioInput.checked = service.isDefault;

			const label = document.createElement('label');
			label.htmlFor = service.id;
			label.textContent = service.name;

			radioDiv.appendChild(radioInput);
			radioDiv.appendChild(label);
			serviceContainer.appendChild(radioDiv);

			// 添加事件监听
			radioDiv.addEventListener('click', (event) => updateSelectedService(service, index, event));
		});

		// 更新radioButtons引用
		radioButtons = document.querySelectorAll('input[type="radio"]');
		setupKeyboardNavigation();
	}

	// 更新已选服务的函数
	function updateSelectedService(service, index, event) {
		currentService = service;
		selectedIndex = index;
		
		// 更新选中状态的样式
		const serviceItems = document.querySelectorAll('.custom-radio');
		serviceItems.forEach(item => item.classList.remove('selected'));
		
		// 找到正确的服务项元素并添加选中样式
		const targetElement = event.currentTarget;
		targetElement.classList.add('selected');
		
		// 滚动到选中的服务项
		targetElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
		
		console.log("已选择服务: " + service.name + " (" + service.value + ")");
	}


	// 输入ip

	// 获取输入框元素
	const inputField = document.getElementById('inputField');
	// 监听输入框的键盘按下事件，并调用处理函数
	inputField.addEventListener('keydown', handleEnterKey);
	inputField.addEventListener('input', handleInput);

	function handleInput(event) {
		inputValue = inputField.value;
		updateIpStorage(inputValue);
	}

	// 定义处理回车事件的函数
	function handleEnterKey(event) {
		// 回车
		if (event.keyCode === 13) {
			serviceHandler();
		}
	}


	function serviceHandler() {
		if (inputValue.trim() === '') {
			console.log('没有输入')
			return;
		}
		if (!currentService) {
			console.log('没有选择服务');
			return;
		}
		if (currentService.type === "custom"){
			handleCustomService();
		} else if (currentService.type === "http") {
			handleHttpService();
		} else if (currentService.type === "https") {
			handleHttpsService();
		} else {
			// Backwards compatibility: treat unknown types as http
			handleHttpService();
		}
	}

	// 计算和打开新标签 - HTTP服务
	function handleHttpService(){
		const fIp = processIp(inputValue);
		const finalUrl = "http://" + fIp + currentService.value;
		openNewTabl(finalUrl);
	}

	// 计算和打开新标签 - HTTPS服务
	function handleHttpsService(){
		const fIp = processIp(inputValue);
		const finalUrl = "https://" + fIp + currentService.value;
		openNewTabl(finalUrl);
	}

	// 保留向后兼容的函数名
	function handleNormalService(){
		return handleHttpService();
	}

	// 创建工具函数对象
	function createToolsObject() {
		return {
			buildUrl: function(options) {
				const {
					protocol = 'http',
					ip,
					port,
					path = '/',
					search = '',
					hash = ''
				} = options;

				if (!ip) {
					throw new Error('buildUrl requires ip parameter');
				}

				let url = `${protocol}://${ip}`;
				
				if (port) {
					url += `:${port}`;
				}
				
				url += path;
				
				if (search) {
					url += search;
				}
				
				if (hash) {
					url += hash;
				}
				
				return url;
			}
		};
	}

	// 获取当前标签页信息
	async function getCurrentTabInfo() {
		return new Promise((resolve) => {
			chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
				if (tabs[0] && tabs[0].url) {
					try {
						const url = new URL(tabs[0].url);
						resolve({
							protocol: url.protocol,
							hostname: url.hostname,
							port: url.port,
							pathname: url.pathname,
							search: url.search,
							hash: url.hash,
							origin: url.origin,
							href: url.href
						});
					} catch (error) {
						console.warn('无法解析当前标签页URL:', error);
						resolve({
							protocol: 'http:',
							hostname: '',
							port: '',
							pathname: '/',
							search: '',
							hash: '',
							origin: '',
							href: ''
						});
					}
				} else {
					// 默认值
					resolve({
						protocol: 'http:',
						hostname: '',
						port: '',
						pathname: '/',
						search: '',
						hash: '',
						origin: '',
						href: ''
					});
				}
			});
		});
	}

	// 验证自定义服务返回结果
	function validateResult(result) {
		if (!result || typeof result !== 'object') {
			throw new Error('返回值必须是对象');
		}
		
		if (!result.url || typeof result.url !== 'string') {
			throw new Error('url字段必须是非空字符串');
		}
		
		if (typeof result.newTab !== 'boolean') {
			throw new Error('newTab字段必须是布尔值');
		}
		
		// 验证URL格式
		try {
			const url = new URL(result.url);
			if (!['http:', 'https:'].includes(url.protocol)) {
				throw new Error('URL必须使用HTTP或HTTPS协议');
			}
		} catch (e) {
			throw new Error('无效的URL格式');
		}
		
		return result;
	}

	// 通过沙箱页面执行自定义函数
	async function executeCustomFunction(customServiceCode, processedIp, tools, currentInfo) {
		return new Promise((resolve, reject) => {
			// 创建隐藏的iframe来加载沙箱页面
			const iframe = document.createElement('iframe');
			iframe.src = chrome.runtime.getURL('sandbox.html');
			iframe.style.display = 'none';
			
			const messageId = 'custom-' + Date.now() + Math.random();
			
			// 监听沙箱页面的响应
			const messageListener = (event) => {
				if (event.data.messageId === messageId) {
					window.removeEventListener('message', messageListener);
					document.body.removeChild(iframe);
					
					if (event.data.success) {
						resolve(event.data.result);
					} else {
						reject(new Error(event.data.error));
					}
				}
			};
			
			window.addEventListener('message', messageListener);
			
			iframe.onload = () => {
				// 向沙箱页面发送执行请求
				iframe.contentWindow.postMessage({
					messageId: messageId,
					customServiceCode: customServiceCode,
					processedIp: processedIp,
					tools: tools, // 注意：函数会丢失，在沙箱中重建
					currentInfo: currentInfo
				}, '*');
			};
			
			document.body.appendChild(iframe);
		});
	}

	// 打开新标签页
	function openNewTab(url) {
		chrome.tabs.create({url: url});
	}

	// 替换当前标签页
	function replaceCurrentTab(url) {
		chrome.tabs.update({url: url});
	}

	// 显示用户友好的错误信息
	function showUserFriendlyError(message) {
		alert(`自定义服务执行失败: ${message}`);
	}

	// 自定义service处理
	async function handleCustomService(){
		try {
			const processedIp = processIp(inputValue);
			const tools = createToolsObject();
			const currentInfo = await getCurrentTabInfo();
			
			// 执行自定义函数，传入三个参数
			const result = await executeCustomFunction(currentService.value, processedIp, tools, currentInfo);
			
			// 验证返回值
			const validResult = validateResult(result);
			
			// 根据返回值执行导航
			if (validResult.newTab) {
				openNewTab(validResult.url);
			} else {
				replaceCurrentTab(validResult.url);
			}
			
		} catch (error) {
			console.error('自定义服务执行失败:', error);
			showUserFriendlyError(error.message);
		}
	}


	// 补全ip
	function processIp(inputString) {
		// 去掉字符串前后的空字符
		inputString = inputString.trim();

		// 判断字符串是否只包含数字或句号
		if (/^[0-9.]+$/.test(inputString)) {
			// 去掉字符串前后的句号
			inputString = inputString.replace(/^\.+|\.+$/g, '');

			// 使用句号分割字符串为数组
			const parts = inputString.split('.');

			// 处理数组中的数字，将不在0-255范围内的数字替换为0
			// const processedParts = parts.map(part => {
			// 	const num = parseInt(part, 10);
			// 	if (!isNaN(num) && num >= 0 && num <= 255) {
			// 		return num.toString();
			// 	} else {
			// 		return '0';
			// 	}
			// });

			// 将数组中的元素使用句号重新join为一个字符串
			const resultString = prefixIpCand[parts.length] + parts.join('.');

			return resultString;
		}
		// 如果字符串不符合要求，返回空字符串
		return '';
	}

	function openNewTabl(url) {
		chrome.tabs.create({
			url
		}
		)
	}



	// --------------------------------------------------------------------------
	// 输入值的存储与恢复

	const ipStorage = {
		get: cb => {
			chrome.storage.sync.get(['inputIp'], result => {
				cb(result.inputIp);
			});
		},
		set: (value, cb) => {
			chrome.storage.sync.set(
				{
					inputIp: value,
				},
				() => {
					cb();
				}
			);
		},
	};

	function setupIpValue(initialValue = "") {
		inputValue = initialValue;
		inputField.value = initialValue;
	}


	function updateIpStorage(val) {
		ipStorage.set(val, () => { });
	}

	function restoreIpValue() {
		ipStorage.get(inputVal => {
			if (typeof inputVal === 'undefined') {
				// default ""
				ipStorage.set("", () => {
					setupIpValue("");
				});
			} else {
				setupIpValue(inputVal);
			}
		});
	}



	async function hanlerDomLoaded() {
		// 生成服务选项
		await generateServiceOptions();
		
		// 恢复IP值并聚焦
		restoreIpValue();
		inputField.focus();
	}

	document.addEventListener('DOMContentLoaded', hanlerDomLoaded);



	// 设置键盘导航
	function setupKeyboardNavigation() {
		// 添加键盘事件监听器，监听上下箭头键
		document.addEventListener('keydown', function (event) {
			if (event.key === "ArrowUp") {
				// 上箭头键
				selectedIndex = ( selectedIndex - 1 + radioButtons.length ) % radioButtons.length;
				radioButtons[selectedIndex].click(); // 模拟单击事件
				event.preventDefault(); // 防止浏览器滚动
				
				// 更新选中状态的样式
				const serviceItems = document.querySelectorAll('.custom-radio');
				serviceItems.forEach(item => item.classList.remove('selected'));
				serviceItems[selectedIndex].classList.add('selected');
				
				// 滚动到选中的服务项
				serviceItems[selectedIndex].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			} else if (event.key === "ArrowDown") {
				// 下箭头键
				selectedIndex = ( selectedIndex + 1 ) % radioButtons.length;
				radioButtons[selectedIndex].click(); // 模拟单击事件
				event.preventDefault(); // 防止浏览器滚动
				
				// 更新选中状态的样式
				const serviceItems = document.querySelectorAll('.custom-radio');
				serviceItems.forEach(item => item.classList.remove('selected'));
				serviceItems[selectedIndex].classList.add('selected');
				
				// 滚动到选中的服务项
				serviceItems[selectedIndex].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			}
		});
	}



	// 设置插件的快捷键
	document.getElementById("shortcutBtnForExtension").addEventListener("click", function (event) {
		chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
	});

	// 跳转到源码仓库
	document.getElementById("sourceCodeBtn").addEventListener("click", function (event) {
		chrome.tabs.create({ url: 'https://github.com/lcok/web-extension-quick-acc' });
	});

	// 打开设置页面
	document.getElementById("settingsBtn").addEventListener("click", function (event) {
		chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
	});


})();
