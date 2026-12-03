package com.lms.backend.security;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Objects;

@Service
public class LmsUserDetailsService implements UserDetailsService {

    private final AppUserRepository userRepository;

    public LmsUserDetailsService(AppUserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String identifier) throws UsernameNotFoundException {
        String trimmed = identifier == null ? "" : identifier.trim();
        AppUser user = PhoneNumberUtils.tryNormalizeIndianMobile(trimmed)
                .flatMap(userRepository::findFirstByPhoneNumber)
                .or(() -> userRepository.findByEmailIgnoreCase(trimmed))
                .orElseThrow(() -> new UsernameNotFoundException("User not found with identifier: " + trimmed));
        return new LmsUserDetails(Objects.requireNonNull(user));
    }
}
